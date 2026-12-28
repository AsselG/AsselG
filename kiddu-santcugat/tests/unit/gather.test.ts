import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) })); // no visitor here

/** The daily job (POST /api/gather): real events and places, without AI, kept true without anyone looking. */
const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-gather-'));
process.env.KIDDU_STORE_DIR = path.join(dir, 'store');
process.env.KIDDU_TEST_HOOKS = '1';
process.env.KIDDU_PLACES_PATH = 'tests/fixtures/places.json';
process.env.KIDDU_SOURCES_PATH = path.join(dir, 'sources.json');
const allow = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };

const { runPipeline } = await import('../../pipeline/run');
const { deleteItem, getDraft, listDrafts, listItems, saveDraft, unpublish } = await import('../../lib/gathering');
const { store } = await import('../../lib/store');

interface Ev { title: string; day?: string; hora?: string; lloc?: string; x?: string; y?: string; desc?: string; tipus?: string }
let kids: Ev[] = [], town: Ev[] = [], osm: unknown[] = [], down = false, osmDown = false, osmReads = 0;
const rss = (l: Ev[]) => `<?xml version="1.0"?><rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><link>https://example.org/${encodeURIComponent(e.title)}</link><description><![CDATA[${e.desc ?? ''}]]></description><tipus>${e.tipus ?? 'Infantils'}</tipus><datainici>${e.day ?? '05/01/2027'}</datainici><datafi></datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>${e.y ?? '41,469'}</y></item>`).join('')}</channel></rss>`;
const server = http.createServer((req, res) => {
  const p = new URL(req.url!, 'http://x').pathname;
  if (p === '/robots.txt') return res.end('User-agent: *\nDisallow: /private/\n');
  if (down) { res.statusCode = 503; return res.end(); }
  if (p === '/osm' && osmDown) return void req.socket.destroy();
  if (p === '/osm') { osmReads++; res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ elements: osm })); }
  res.setHeader('content-type', 'text/xml'); res.end(rss(p === '/kids' ? kids : town));
});
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, r));
  const at = `http://localhost:${(server.address() as AddressInfo).port}`;
  writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': [
    { id: 'kids', type: 'rss', url: `${at}/kids`, enabled: true },
    { id: 'town', type: 'rss', url: `${at}/town`, enabled: true, titles_with: ['famili', 'reis', 'infantil'], titles_without: ['va x tu'] },
    { id: 'page', type: 'web', url: `${at}/page`, enabled: true },
    { id: 'osm', type: 'overpass', url: `${at}/osm`, enabled: true, refresh_days: 7 },
  ] } }));
});
afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
beforeEach(async () => {
  for (const k of await store().list('')) await store().del(k);
  kids = []; town = []; osm = []; down = false; osmDown = false; osmReads = 0; allow(true);
});
const run = (now = '2026-12-28T04:00') => runPipeline({ area: 'sant-cugat', ai: false, now });
const shown = async () => (await listItems()).filter((i) => i.type === 'event' || !i.sourceUrl.includes('openstreetmap')).map((i) => i.title.ca).sort();
const many = (n: number): Ev[] => Array.from({ length: n }, (_, i) => ({ title: `Taller ${i}` }));

describe('events from the town hall', () => {
  it('are published by themselves only when the site config allows it', async () => {
    kids = [{ title: 'Titelles' }];
    allow(false); await run();
    expect(await shown()).toEqual([]);
    expect(await listDrafts('pending')).toHaveLength(1);
    allow(true); await run('2026-12-29T04:00'); // the owner said yes: what was waiting without a problem goes out
    expect(await shown()).toEqual(['Titelles']);
  });
  it('wait for the editor when the time or the place is unknown', async () => {
    kids = [{ title: 'Sense hora', hora: '' }, { title: 'Sense lloc', lloc: 'Espai públic', x: '', y: '' }];
    await run();
    expect(await shown()).toEqual([]);
    expect(await listDrafts('pending')).toHaveLength(2);
  });
  it('take the place from another event in the same agenda', async () => {
    kids = [{ title: 'Amb mapa', lloc: 'Teatre Nou' }, { title: 'Sense mapa', lloc: 'Teatre Nou', x: '', y: '' }];
    await run();
    expect(await shown()).toEqual(['Amb mapa', 'Sense mapa']);
  });
  it('from the whole agenda count only when the title is for families', async () => {
    town = [{ title: "Cavalcada dels Reis d'Orient" }, { title: 'Jazz per a adults' }, { title: 'Va x Tu infantil' }, { title: 'Els unifamiliars, a debat' }];
    kids = [{ title: "Cavalcada dels Reis d'Orient" }];
    await run();
    expect(await shown()).toEqual(["Cavalcada dels Reis d'Orient"]);
    expect((await listItems())[0].sources).toHaveLength(2);
  });
  it('disappear when the town hall takes them off or cancels them, and come back if it changes its mind', async () => {
    kids = [...many(6), { title: 'Contes' }, { title: 'Circ' }];
    await run();
    kids = [...many(6), { title: 'CANCEL·LAT. Contes' }];
    const r = await run('2026-12-29T04:00');
    expect(await shown()).toEqual(many(6).map((e) => e.title));
    expect(r.totals.withdrawn).toBe(2);
    expect(await listDrafts('pending')).toEqual([]);
    kids = [...many(6), { title: 'Circ' }];
    await run('2026-12-30T04:00');
    expect(await shown()).toContain('Circ');
  });
  it('move when the town hall moves them', async () => {
    kids = [...many(6), { title: 'Contes', hora: '17:00' }];
    await run();
    kids = [...many(6), { title: 'Contes', hora: '18:30' }];
    await run('2026-12-29T04:00');
    const contes = (await listItems()).filter((i) => i.title.ca === 'Contes');
    expect(contes.map((i) => i.start)).toEqual(['2027-01-05T18:30']);
  });
  it('stay when the feed is down, empty or suddenly loses most of them', async () => {
    kids = many(12); await run();
    down = true; expect((await run('2026-12-29T04:00')).sources[0].status).toBe('error');
    down = false; kids = []; expect((await run('2026-12-30T04:00')).sources[0].status).toBe('error');
    kids = many(3); expect((await run('2026-12-31T04:00')).sources[0].status).toBe('error');
    expect(await shown()).toHaveLength(12);
  });
  it('that the editor took off or rejected do not come back', async () => {
    kids = [{ title: 'Fora' }, { title: 'Rebutjat' }]; await run();
    const id = async (t: string) => (await listItems()).find((i) => i.title.ca === t)!.id;
    await unpublish(await id('Fora'), '2026-12-28T10:00');
    const d = (await getDraft((await id('Rebutjat')).slice(2)))!;
    await deleteItem(`s-${d.id}`); await saveDraft({ ...d, status: 'rejected' });
    await run('2026-12-29T04:00');
    expect(await shown()).toEqual([]);
  });
  it('keep what the editor corrected', async () => {
    kids = [{ title: 'Contes', desc: 'Edat: +3 anys' }]; await run();
    const d = (await listDrafts('published'))[0];
    kids[0].desc = 'Edat: +5 anys'; await run('2026-12-29T04:00');
    expect((await listItems())[0].ageMin).toBe(5); // nobody touched it: follows the town hall
    const { publishDraft } = await import('../../lib/gathering');
    await publishDraft({ ...(await getDraft(d.id))!, edited: true, item: { ...d.item, ageMin: 4 } }, 'editor', '2026-12-29T10:00');
    await run('2026-12-30T04:00');
    expect((await listItems())[0]).toMatchObject({ ageMin: 4, lastChecked: '2026-12-30' });
  });
  it('past ones leave the queue, and the archive after the time in the config', async () => {
    allow(false); kids = [{ title: 'Vell', day: '28/12/2026' }]; await run();
    kids = [{ title: 'Nou' }]; await run('2026-12-29T04:00');
    expect((await listDrafts('pending')).map((d) => d.item.title.ca)).toEqual(['Nou']);
    allow(true); await run('2026-12-30T04:00');
    kids = [{ title: 'Altre', day: '01/06/2027' }]; await run('2027-02-01T04:00');
    expect(await shown()).toEqual(['Altre', 'Nou']);
    await run('2027-05-01T04:00');
    expect(await shown()).toEqual(['Altre']);
    expect(await listDrafts()).toHaveLength(1);
  });
  it('web pages wait: the hosted job has no AI', async () => {
    expect((await run()).sources.find((s) => s.id === 'page')!.status).toBe('needs-ai');
  });
});

describe('places from OpenStreetMap', () => {
  const el = (type: string, id: number, tags: Record<string, string>, at = [41.47, 2.08]) => ({ type, id, tags, ...(type === 'node' ? { lat: at[0], lon: at[1] } : { center: { lat: at[0], lon: at[1] }, bounds: { minlat: at[0] - 0.0004, maxlat: at[0] + 0.0004, minlon: at[1] - 0.0005, maxlon: at[1] + 0.0005 } }) });
  it('a playground without a name takes the name of its park; the rest is left out', async () => {
    osm = [
      el('way', 1, { leisure: 'park', name: 'Parc de Prova' }), el('node', 2, { leisure: 'playground' }, [41.4702, 2.0802]), el('node', 3, { leisure: 'playground' }, [41.4703, 2.0803]),
      el('node', 4, { leisure: 'playground' }, [41.48, 2.09]), // nothing with a name near
      el('node', 5, { leisure: 'playground', name: 'Pati parvulari', access: 'private' }),
      el('way', 6, { leisure: 'park', name: 'Plaça Seca' }, [41.49, 2.07]), // a square without a playground
      el('node', 7, { amenity: 'library', name: 'Biblioteca Nova', opening_hours: 'Mo-Fr 15:30-20:30; Sa 10:00-14:00; PH off', website: 'https://example.org/bib', wheelchair: 'yes' }),
    ];
    await run();
    const items = await listItems();
    expect(items.map((i) => i.title.ca).sort()).toEqual(['Biblioteca Nova', 'Parc de Prova']);
    expect(items.find((i) => i.title.ca === 'Parc de Prova')).toMatchObject({ type: 'place', price: 0, indoor: false, facilities: ['Playground'], sourceUrl: 'https://www.openstreetmap.org/way/1' });
    expect(items.find((i) => i.title.ca === 'Parc de Prova')!.openingHours, 'not guessed').toBeUndefined();
    const lib = items.find((i) => i.title.ca === 'Biblioteca Nova')!;
    expect(lib).toMatchObject({ indoor: true, themes: ['education'], facilities: ['Wheelchair access'] });
    expect(lib.openingHours).toEqual({ mon: [['15:30', '20:30']], tue: [['15:30', '20:30']], wed: [['15:30', '20:30']], thu: [['15:30', '20:30']], fri: [['15:30', '20:30']], sat: [['10:00', '14:00']] });
  });
  it('come from the checked-in copy, with its own date, until the live service has answered once', async () => {
    osmDown = true;
    const r = await run('2026-12-28T04:00');
    const copy = await listItems();
    expect(copy.length).toBeGreaterThan(15);
    expect(copy.map((i) => i.title.ca)).toContain('Biblioteca Central Gabriel Ferrater');
    expect(new Set(copy.map((i) => i.lastChecked)), 'not "checked today": nobody checked today').toEqual(new Set(['2026-11-29']));
    expect(r.sources.find((x) => x.id === 'osm')!.error).toMatch(/copy of 2026-11-29/);
    osmDown = false; osm = [el('node', 7, { amenity: 'library', name: 'Biblioteca' })];
    await run('2026-12-29T04:00');
    expect(await listItems(), 'a live answer missing nearly all of them is a fault').toHaveLength(copy.length + 1);
    osmDown = true;
    const later = await run('2027-01-10T04:00');
    expect(later.sources.find((x) => x.id === 'osm')!.status, 'it did answer before: say it is down, do not go back in time').toBe('error');
  });
  it('are read once a week, not every day', async () => {
    osm = [el('node', 7, { amenity: 'library', name: 'Biblioteca' })];
    await run('2026-12-28T04:00'); await run('2026-12-29T04:00'); await run('2027-01-03T04:00');
    expect(osmReads).toBe(1);
    await run('2027-01-04T04:00');
    expect(osmReads).toBe(2);
    expect((await listItems())[0].lastChecked).toBe('2027-01-04');
  });
  it('a public square shows on any day a parent picks; a library without hours does not', async () => {
    osm = [
      el('way', 1, { place: 'square', name: 'Plaça de Prova' }), el('node', 2, { leisure: 'playground' }),
      el('node', 7, { amenity: 'library', name: 'Biblioteca' }),
      el('way', 8, { leisure: 'park', name: 'Parc amb Porta', opening_hours: 'Mo-Fr 08:00-20:00' }, [41.48, 2.09]), el('node', 9, { leisure: 'playground' }, [41.48, 2.09]),
    ];
    await run('2026-12-28T04:00');
    const { visibleItems } = await import('../../lib/filters');
    const on = async (when: 'today' | 'weekend') => visibleItems(await listItems(), { when }, { now: '2026-12-28T10:00', center: [41.47, 2.08], radiusKm: 8, warnAfterDays: 30, hideAfterDays: 90 }).map((x) => x.item.title.ca).sort();
    expect(await on('today'), 'Monday').toEqual(['Parc amb Porta', 'Plaça de Prova']);
    expect(await on('weekend'), 'hours that are known still count').toEqual(['Plaça de Prova']);
  });
  it('hours we cannot read are "not specified", never guessed', async () => {
    const { openingHours } = await import('../../pipeline/osm');
    expect(openingHours('24/7')).toBe('always');
    expect(openingHours('Mo-Su,PH 08:00-21:00')).toEqual(Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, [['08:00', '21:00']]])));
    for (const h of [undefined, '', 'sunrise-sunset', 'Apr-Sep: Mo-Su 08:00-21:00', 'Mo-Fr 10:00+', 'Mo 25:00-26:00', 'Sa[1] 10:00-12:00']) expect(openingHours(h), String(h)).toBeUndefined();
  });
});

it('the job is hidden without the key', async () => {
  process.env.KIDDU_ADMIN_KEY = 'unit-test-admin-key';
  const { NextRequest } = await import('next/server');
  const { POST } = await import('../../app/api/gather/route');
  const call = (h: Record<string, string>) => POST(new NextRequest('http://localhost/api/gather', { method: 'POST', headers: h }));
  expect((await call({ authorization: 'Bearer nope' })).status).toBe(404);
  kids = [{ title: 'Titelles', day: '05/01/2099' }];
  const ok = await call({ authorization: 'Bearer unit-test-admin-key' });
  expect(ok.status).toBe(200);
  expect((await ok.json()).totals.published).toBe(1);
});
