import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
const { getDraft, listDrafts, listItems, publishDraft, unpublish } = await import('../../lib/gathering');
const { store } = await import('../../lib/store');

interface Ev { title: string; day?: string; hora?: string; lloc?: string; x?: string; y?: string; desc?: string; tipus?: string; fi?: string; guid?: string }
let kids: Ev[] = [], town: Ev[] = [], osm: unknown[] = [], down = false, townDown = false, forbid = false, onRead: (() => Promise<unknown>) | null = null, osmDown = false, osmReads = 0;
const rss = (l: Ev[]) => `<?xml version="1.0"?><rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><link>https://example.org/${encodeURIComponent(e.title)}</link><description><![CDATA[${e.desc ?? ''}]]></description><tipus>${e.tipus ?? 'Infantils'}</tipus><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.fi ?? ''}</datafi><guid>${e.guid ?? ''}</guid><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>${e.y ?? '41,469'}</y></item>`).join('')}</channel></rss>`;
const server = http.createServer(async (req, res) => {
  const p = new URL(req.url!, 'http://x').pathname;
  if (forbid) { res.statusCode = 403; return res.end(); }
  if (onRead && p === '/kids') { const f = onRead; onRead = null; await f(); }
  if (p === '/robots.txt') return res.end('User-agent: *\nDisallow: /private/\n');
  if (p === '/town' && townDown) { res.statusCode = 503; return res.end(); }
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
  kids = []; town = []; osm = []; down = false; townDown = false; forbid = false; onRead = null; osmDown = false; osmReads = 0; allow(true);
});
const run = (now = '2026-12-28T04:00') => runPipeline({ area: 'sant-cugat', ai: false, now });
const shown = async () => (await listItems()).filter((i) => i.type === 'event' || !i.sourceUrl.includes('openstreetmap')).map((i) => i.title.ca).sort();
const many = (n: number): Ev[] => Array.from({ length: n }, (_, i) => ({ title: `Taller ${i}` }));

/** Independent review round 7: what happens to an event after it was published. */
const on = async (title: string) => (await listItems()).filter((i) => i.title.ca!.includes(title)).map((i) => i.start);
const draftOf = async (title: string) => (await listDrafts()).find((d) => d.item.title.ca!.includes(title))!;
const D2 = '2026-12-29T04:00', D3 = '2026-12-30T04:00';
const both = (e: Ev): Ev => ({ ...e, title: `${e.title} infantil` });

describe('cancelled is a message, not a missing event', () => {
  it('a storm: however many are cancelled, all of them go (M1)', async () => {
    kids = many(8); await run();
    kids = many(8).map((e, i) => (i < 6 ? { ...e, title: `CANCEL·LAT ${e.title}` } : e));
    const r = await run(D2);
    expect(await shown()).toEqual(['Taller 6', 'Taller 7']);
    expect(r.sources[0].status).toBe('ok');
  });
  it('also when some moved the same day: only the new times are shown (M1)', async () => {
    kids = many(8).map((e, i) => ({ ...e, guid: `${i}` })); await run();
    kids = kids.map((e, i) => (i < 3 ? { ...e, hora: '16:00' } : i < 6 ? { ...e, title: `${e.title} (CANCEL·LAT)` } : e));
    await run(D2);
    expect((await listItems()).map((i) => i.start!.slice(11)).sort()).toEqual(['11:00', '11:00', '16:00', '16:00', '16:00']);
  });
  it('one feed says cancelled while the other is down or still lists it: it goes, and stays away (M1)', async () => {
    const e = both({ title: 'Contes', guid: '7' });
    kids = [e, ...many(3)]; town = [e]; await run();
    kids = [{ ...e, title: `CANCEL·LAT ${e.title}` }, ...many(3)]; townDown = true; await run(D2);
    expect(await on('Contes')).toEqual([]);
    townDown = false; await run(D3);
    expect(await on('Contes')).toEqual([]);
    kids = [e, ...many(3)]; await run('2026-12-31T04:00');
    expect(await on('Contes'), 'the same feed takes it back').toHaveLength(1);
  });
  it('in other words, with or without the event number (M2)', async () => {
    const words = ['ANUL·LAT Contes', "S'ajorna: Titelles", 'Posposat: Circ', 'Màgia - SUSPÈS', 'Aplazado Dansa'], clean = ['Contes', 'Titelles', 'Circ', 'Màgia', 'Dansa'];
    kids = [...clean.map((title) => ({ title })), { title: 'Teatre de suspens' }]; await run();
    expect(await shown()).toHaveLength(6);
    kids = [...words.map((title) => ({ title })), { title: 'Teatre de suspens' }]; await run(D2);
    expect(await shown()).toEqual(['Teatre de suspens']);
  });
  it.each([
    ['desc', "Avís (04/11/2026): L'acte s'anul·la"], ['desc', "Avís (05/10/2026): es posposa al 5 de novembre"], ['desc', 'ACTIVITAT CANCEL·LADA per la pluja'], ['desc', 'Avís (02/01/2027): canvi de lloc'], ['lloc', 'Plaça Barcelona (CANCEL·LAT)'],
  ])('said in the %s ("%s"): off the site and to the editor (M2)', async (field, text) => {
    kids = [{ title: 'Contes', guid: '7' }]; await run();
    expect(await on('Contes')).toHaveLength(1);
    kids = [{ title: 'Contes', guid: '7', [field]: text }]; await run(D2);
    expect(await on('Contes')).toEqual([]);
    const d = await draftOf('Contes');
    expect(d.status).toBe('pending'); expect(d.issues.join()).toMatch(/cancel/);
    await publishDraft({ ...d, edited: true }, 'editor', '2026-12-29T09:00'); await run(D3);
    expect(await on('Contes'), 'the editor read it and decided').toHaveLength(1);
  });
  it('an event of several days can be taken off after it started (M3)', async () => {
    const fira = { title: 'Fira', day: '28/12/2026', fi: '05/01/2027', guid: '1' }, gran = { ...fira, title: 'Mercat', guid: '2' };
    kids = [fira, gran, ...many(3)]; await run();
    await run(D2); expect(await on('Fira'), 'it is still running').toHaveLength(1);
    kids = [{ ...fira, title: 'CANCEL·LAT Fira' }, ...many(3)]; await run(D3);
    expect([await on('Fira'), await on('Mercat')]).toEqual([[], []]);
  });
});

describe('the editor has the last word', () => {
  it('when the town hall changes a title (M4)', async () => {
    kids = [{ title: 'Contes', guid: '1' }, { title: 'Circ', guid: '2' }]; await run();
    const d = await draftOf('Contes');
    await publishDraft({ ...d, edited: true, item: { ...d.item, start: '2027-01-05T17:00' } }, 'editor', '2026-12-28T09:00');
    await unpublish((await draftOf('Circ')).id.replace(/^/, 's-'), '2026-12-28T09:00');
    kids = [{ title: 'Contes - EXHAURIT', guid: '1' }, { title: 'Circ - 2 funcions', guid: '2' }]; await run(D2);
    expect(await on('Contes')).toEqual(['2027-01-05T17:00']); expect(await on('Circ')).toEqual([]);
    expect(await listDrafts()).toHaveLength(2);
  });
  it('but is asked again when the day, time or place of a corrected event changes (M4)', async () => {
    kids = [{ title: 'Contes', guid: '1' }]; await run();
    const d = await draftOf('Contes');
    await publishDraft({ ...d, edited: true, item: { ...d.item, price: 3 } }, 'editor', '2026-12-28T09:00');
    kids = [{ title: 'Contes', guid: '1', day: '06/01/2027' }]; await run(D2);
    expect(await on('Contes'), 'nobody is sent on the old day').toEqual([]);
    const q = await draftOf('Contes');
    expect(q.status).toBe('pending'); expect(q.item.price, 'the correction is kept').toBe(3); expect(q.issues.join()).toMatch(/changed/i);
  });
  it('two events can swap or reuse a title and time without mixing (M4)', async () => {
    kids = [{ title: 'Contes', guid: '1' }]; await run();
    kids = [{ title: 'Contes', guid: '1', hora: '12:00' }, { title: 'Contes', guid: '2' }]; await run(D2);
    expect((await on('Contes')).sort()).toEqual(['2027-01-05T11:00', '2027-01-05T12:00']);
  });
  it('when they press a button during a run (M5)', async () => {
    kids = [{ title: 'Contes' }, { title: 'Circ' }]; await run();
    const c = await draftOf('Circ');
    onRead = async () => { await unpublish(`s-${(await draftOf('Contes')).id}`, D2); await publishDraft({ ...c, edited: true, item: { ...c.item, start: '2027-01-05T18:00' } }, 'editor', D2); };
    await run(D2);
    expect(await on('Contes')).toEqual([]); expect((await draftOf('Contes')).held).toBe(true);
    expect(await on('Circ')).toEqual(['2027-01-05T18:00']); expect((await draftOf('Circ')).item.start).toBe('2027-01-05T18:00');
    await run(D3); expect(await on('Contes')).toEqual([]); expect(await on('Circ')).toEqual(['2027-01-05T18:00']);
  });
  it.each(['draft:', 'catalogue:items'])('when they publish while a run is still reading the store (right after it read %s)', async (key) => {
    allow(false); kids = [{ title: 'Contes' }]; await run();
    const d = await draftOf('Contes'), st = store(), get = st.get.bind(st);
    let armed = true;
    st.get = (async (k: string) => {
      const v = await get(k);
      if (armed && k.startsWith(key)) { armed = false; await publishDraft({ ...d, edited: true }, 'editor', D2); }
      return v;
    }) as typeof st.get;
    try { await runPipeline({ area: 'sant-cugat', ai: false, now: D2, types: ['overpass'] }); } finally { st.get = get; } // a run that has nothing to do with this event
    expect(armed).toBe(false);
    expect(await on('Contes')).toHaveLength(1); expect((await draftOf('Contes')).status).toBe('published');
  });
  it('a published event missing from the site is put back', async () => {
    kids = [{ title: 'Contes' }]; await run();
    const d = await draftOf('Contes'); await publishDraft({ ...d, edited: true }, 'editor', D2);
    await (await import('../../lib/gathering')).deleteItem(`s-${d.id}`); // a run or a click that stopped half-way
    await run(D2); expect(await on('Contes')).toHaveLength(1);
  });
  it('a rejected event is never public (M6)', async () => {
    kids = [{ title: 'Contes' }]; await run();
    const d = await draftOf('Contes');
    await (await import('../../lib/gathering')).rejectDraft(d, 'not for families', '2026-12-28T09:00');
    expect(await on('Contes')).toEqual([]);
    await (await import('../../lib/gathering')).changeItems([{ ...d.item, id: `s-${d.id}`, lat: 41, lng: 2, status: 'published' }]); // left behind by an older version
    await run(D2); expect(await on('Contes')).toEqual([]);
  });
});

describe('smaller ones', () => {
  it('hours that are listed but unreadable are not "open to everyone"; residents only is not public (N1)', async () => {
    const { osmPlaces } = await import('../../pipeline/osm');
    const pg = (id: number, name: string, tags: Record<string, string>) => ({ type: 'node' as const, id, lat: 41.47 + id / 100, lon: 2.08, tags: { leisure: 'playground', name, ...tags } });
    const got = osmPlaces([pg(1, 'Pla U', {}), pg(2, 'Pla Dos', { opening_hours: 'Oct-Mar: Mo-Su 10:00-18:00' }), pg(3, 'Pla Tres', { opening_hours: 'Sa,Su off' }), pg(4, 'Pla Quatre', { access: 'residents' }), pg(5, 'Pla Cinc', { fee: 'yes' }), pg(6, 'Pla Sis', { access: 'yes' })], { now: D2, town: 'x' });
    expect(got.map(({ v }) => [v.item.title.ca, !!v.item.publicSpace])).toEqual([['Pla U', true], ['Pla Dos', false], ['Pla Tres', false], ['Pla Cinc', false], ['Pla Sis', true]]);
  });
  it('the copy of the map is used when the service refuses everything (N2)', async () => {
    forbid = true; await run();
    expect((await listItems()).filter((i) => i.type === 'place').length).toBeGreaterThan(15);
  });
  it('events of a source that is no longer read go to the editor (N3)', async () => {
    const file = process.env.KIDDU_SOURCES_PATH!, all = readFileSync(file, 'utf8');
    kids = [{ title: 'Contes' }, { title: 'Circ' }]; town = [{ title: 'Reis' }]; await run();
    await publishDraft({ ...(await draftOf('Circ')), edited: true }, 'editor', '2026-12-28T09:00');
    const j = JSON.parse(all); j.areas['sant-cugat'][0].enabled = false; writeFileSync(file, JSON.stringify(j));
    try { await runPipeline({ area: 'sant-cugat', ai: false, now: D2, tidy: true }); } finally { writeFileSync(file, all); }
    expect(await shown()).toEqual(['Circ', 'Reis']);
    expect((await draftOf('Contes')).status).toBe('pending');
  });
});
