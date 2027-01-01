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
/** One feed per town: which one is read now. `kids`: the children's page of the agenda; `town`: the whole agenda, another address of the same site. */
let sourcesFile = '';
const read = (...ids: string[]) => { const j = JSON.parse(sourcesFile); for (const x of j.areas['sant-cugat']) if (x.type === 'rss') x.enabled = ids.includes(x.id); writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify(j)); };
beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, r));
  const at = `http://localhost:${(server.address() as AddressInfo).port}`;
  writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': [
    { id: 'kids', type: 'rss', url: `${at}/kids`, enabled: true },
    { id: 'town', type: 'rss', url: `${at}/town`, enabled: false, types_with: ['Infantils'], titles_with: ['famili', 'reis', 'infantil'], titles_without: ['va x tu'] },
    { id: 'page', type: 'web', url: `${at}/page`, enabled: true },
    { id: 'osm', type: 'overpass', url: `${at}/osm`, enabled: true, refresh_days: 7 },
  ] } }));
  sourcesFile = readFileSync(process.env.KIDDU_SOURCES_PATH!, 'utf8');
});
afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
beforeEach(async () => {
  for (const k of await store().list('')) await store().del(k);
  kids = []; town = []; osm = []; down = false; townDown = false; forbid = false; onRead = null; osmDown = false; osmReads = 0; allow(true); read('kids');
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
    expect([await on('Contes'), await on('Circ')], 'asked again (Assel, 28 Dec 2026)').toEqual([[], []]);
    expect(await listDrafts()).toHaveLength(2); expect((await draftOf('Contes')).item.start, 'the correction is kept').toBe('2027-01-05T17:00');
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
    kids = [{ title: 'Contes' }, { title: 'Circ' }]; await run();
    await publishDraft({ ...(await draftOf('Circ')), edited: true }, 'editor', '2026-12-28T09:00');
    const j = JSON.parse(all); j.areas['sant-cugat'][0].enabled = false; writeFileSync(file, JSON.stringify(j));
    try { await runPipeline({ area: 'sant-cugat', ai: false, now: D2, tidy: true }); } finally { writeFileSync(file, all); }
    expect(await shown(), 'also what an editor published (round 8, m5)').toEqual([]);
    expect([(await draftOf('Contes')).status, (await draftOf('Circ')).status]).toEqual(['pending', 'pending']);
  });
});

/** Independent review round 8: a decision belongs to what the source said when it was taken. */
describe('a decision is tied to what the source said', () => {
  const editor = async (title: string, change: Record<string, unknown> = {}, now = D2) => { const d = await draftOf(title); await publishDraft({ ...d, edited: true, item: { ...d.item, ...change } }, 'editor', now); };
  it.each([true, false])('a second notice in the text asks the editor again (M2, auto-publish %s)', async (auto) => {
    allow(auto); kids = [{ title: 'Contes', guid: '7', desc: 'Avís (28/12/2026): canvi de lloc.' }]; await run(); await editor('Contes');
    await run(D2); expect(await on('Contes'), 'nothing new was said').toHaveLength(1);
    kids[0].desc += " Avís (30/12/2026): L'acte s'anul·la!"; await run(D3);
    expect(await on('Contes')).toEqual([]); expect((await draftOf('Contes')).status).toBe('pending');
    await run('2026-12-31T04:00'); expect(await on('Contes'), 'still waiting for the editor').toEqual([]);
    await editor('Contes', {}, '2026-12-31T09:00'); await run('2027-01-01T04:00'); expect(await on('Contes')).toHaveLength(1);
  });
  it('also when the first text only spoke about refunds (M2)', async () => {
    kids = [{ title: 'Contes', guid: '7', desc: "En cas de cancel·lació es retornarà l'import." }]; await run(); await editor('Contes');
    kids[0].desc = "L'acte s'anul·la. En cas de cancel·lació es retornarà l'import."; await run(D2); expect(await on('Contes')).toEqual([]);
  });
  it('an older draft without stored facts: the first reading is looked at again (M1)', async () => {
    allow(false); kids = [{ title: 'Contes' }]; await run();
    const old = await draftOf('Contes'); delete old.feedIds; for (const x of old.sources) { delete x.facts; delete x.until; } await store().set(`draft:${old.id}`, old);
    await editor('Contes'); kids = [{ title: 'Contes', guid: '7', desc: "Avís (20/12/2026): L'acte s'anul·la!" }];
    await run(D2); expect(await on('Contes')).toEqual([]);
  });
  it.each(['reject', 'correct', 'take off'])('%s, then it moves to a later day: the decision is remembered (M3)', async (what) => {
    kids = [{ title: 'Contes', guid: '7' }]; await run(); const g = await import('../../lib/gathering');
    if (what === 'reject') await g.rejectDraft(await draftOf('Contes'), 'not for families', D2);
    else if (what === 'correct') await editor('Contes', { start: '2027-01-05T17:00' });
    else await unpublish(`s-${(await draftOf('Contes')).id}`, D2);
    kids[0].day = '12/01/2027'; await run(D3);
    for (const day of ['06', '07', '08']) { await run(`2027-01-${day}T04:00`); expect(await on('Contes'), `${what}, ${day} January`).toEqual([]); }
    expect(await listDrafts()).toHaveLength(1);
    await run('2027-01-13T04:00'); expect(await listDrafts(), 'over, but the decision is kept').toHaveLength(1);
    kids.shift(); kids.push({ title: 'Altre', day: '01/12/2027' }); await run('2027-08-01T04:00'); expect((await listDrafts()).map((d) => d.item.title.ca), 'months later: forgotten').toEqual(['Altre']);
  });
  it('the decision also survives a postponement in the title and a morning without the feed (M3)', async () => {
    kids = [{ title: 'Contes', guid: '7' }, { title: 'Circ', guid: '8' }]; await run(); const g = await import('../../lib/gathering');
    for (const x of ['Contes', 'Circ']) await g.rejectDraft(await draftOf(x), 'no', D2);
    kids = [{ title: 'AJORNAT Contes', guid: '7', day: '12/01/2027' }, { title: 'Circ', guid: '8' }]; await run('2027-01-05T04:00');
    down = true; await run('2027-01-06T04:00'); down = false;
    kids = [{ title: 'Contes', guid: '7', day: '12/01/2027' }, { title: 'Circ', guid: '8', day: '12/01/2027' }]; await run('2027-01-07T04:00');
    expect(await shown()).toEqual([]);
  });
  it('an editor may publish it although the title says cancelled, until the source says something new (m2)', async () => {
    kids = [{ title: 'Contes', guid: '7' }]; await run(); kids = [{ title: 'CANCEL·LAT Contes', guid: '7' }]; await run(D2);
    const d = await draftOf('Contes'); await publishDraft({ ...d, edited: true, confirmed: true }, 'editor', D2);
    await run(D3); expect(await on('Contes')).toHaveLength(1);
    kids = [{ title: 'Contes', guid: '7' }]; await run('2026-12-31T04:00'); expect(await on('Contes'), 'the source agrees now').toHaveLength(1);
    kids = [{ title: 'CANCEL·LAT Contes', guid: '7' }]; await run('2027-01-01T04:00'); expect(await on('Contes'), 'cancelled again: new').toEqual([]);
  });
  it('refused, then cancelled: an editor who changes their mind is still told', async () => {
    kids = [{ title: 'Contes', guid: '7' }]; await run(); await (await import('../../lib/gathering')).rejectDraft(await draftOf('Contes'), 'no', D2);
    kids = [{ title: 'CANCEL·LAT Contes', guid: '7' }]; await run(D2);
    expect((await draftOf('Contes')).status).toBe('rejected'); expect((await draftOf('Contes')).cancelledBy).toHaveLength(1);
    kids = [{ title: 'Contes', guid: '7' }]; await run(D3);
    expect((await draftOf('Contes')).status).toBe('rejected'); expect((await draftOf('Contes')).cancelledBy).toBeUndefined();
  });
  it('two entries with the same title, time and place stay two (m3)', async () => {
    kids = [{ title: 'Contes', guid: '1' }, { title: 'Contes', guid: '2' }]; await run();
    kids = [{ title: 'Contes', guid: '1' }, { title: 'Contes', guid: '2', hora: '17:00' }]; await run(D2);
    expect((await on('Contes')).sort()).toEqual(['2027-01-05T11:00', '2027-01-05T17:00']);
    await editor('Contes'); await run(D3); expect(await on('Contes')).toHaveLength(2);
    kids[0].title = 'CANCEL·LAT Contes'; await run('2026-12-31T04:00'); expect(await on('Contes'), 'only the cancelled one goes').toEqual(['2027-01-05T17:00']);
  });
  it('a second entry just like one the editor refused does not publish itself (m3)', async () => {
    kids = [{ title: 'Contes', guid: '1' }]; await run(); await (await import('../../lib/gathering')).rejectDraft(await draftOf('Contes'), 'no', D2);
    kids.push({ title: 'Contes', guid: '2' }); await run(D2); await run(D3); expect(await on('Contes')).toEqual([]);
  });
  it.each([true, false])('a day corrected to a later one stays until then; the feed still lists it: %s (m6)', async (stays) => {
    kids = [{ title: 'Contes', guid: '7' }, ...many(3).map((e) => ({ ...e, day: '20/01/2027' }))]; await run(); await editor('Contes', { start: '2027-01-07T11:00' });
    await run('2027-01-05T04:00'); if (!stays) kids.shift();
    await run('2027-01-06T04:00'); expect(await on('Contes')).toEqual(['2027-01-07T11:00']);
    if (stays) { kids[0].desc = "Avís (06/01/2027): L'acte s'anul·la!"; await run('2027-01-07T04:00'); expect(await on('Contes')).toEqual([]); }
  });
  it('more words for cancelled (m7)', async () => {
    const { isCancelled } = await import('../../pipeline/feeds');
    for (const x of ['CANCE\u0140LAT Contes', 'CANCE\u013FLAT Contes', 'Contes (cancelled)', 'DESCONVOCAT Contes', 'NO ES FARÀ: Contes', 'Contes: queda sense efecte', 'No se hará: Cuentos', 'Contes: no tindrà lloc']) expect(isCancelled(x), x).toBe(true);
    for (const x of ['Teatre de suspens', 'Efectes especials', 'Contes al vol']) expect(isCancelled(x), x).toBe(false);
    kids = [{ title: 'Contes', desc: 'Canvi de data: es farà el dia 7' }]; await run(); expect(await on('Contes')).toEqual([]);
  });
  it('a public item somebody changed during the run is left as they left it (m9)', async () => {
    kids = [{ title: 'Contes' }]; await run(); const g = await import('../../lib/gathering'), it0 = (await listItems())[0];
    onRead = () => g.changeItems([{ ...it0, price: 99 }]); await run(D2);
    expect((await listItems())[0].price).toBe(99);
    onRead = () => g.changeItems([], [it0.id]); await run(D3); expect(await listItems(), 'not put back in the same run').toHaveLength(0);
  });
  it('an editor who confirms an event of a source that is switched off is not asked every morning (m5)', async () => {
    const file = process.env.KIDDU_SOURCES_PATH!, all = readFileSync(file, 'utf8'), j = JSON.parse(all); kids = [{ title: 'Contes' }]; await run();
    j.areas['sant-cugat'][0].enabled = false; writeFileSync(file, JSON.stringify(j)); const tidy = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, now, tidy: true });
    try { await tidy(D2); expect(await on('Contes')).toEqual([]); await editor('Contes'); await tidy(D3); expect(await on('Contes')).toHaveLength(1); } finally { writeFileSync(file, all); }
  });
});

/** Independent review round 9. Assel, 28 Dec 2026: any change after a decision asks again; both versions are shown; decisions are kept for months. */
describe('three rules instead of special cases', () => {
  const lib = () => import('../../lib/gathering');
  const editor = async (title: string, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => { const d = await draftOf(title); await publishDraft({ ...d, edited: true, item: { ...d.item, ...change } }, 'editor', now); };
  const other = { title: 'Altre', day: '20/02/2027' };
  it.each([
    { desc: "Avís: l'activitat es trasllada al Teatre Mira-sol" }, { desc: "L'acte no es durà a terme" }, { desc: 'Qualsevol altra frase' }, { title: 'Contes per a adults' }, { x: '2,0400' }, { lloc: 'Teatre' }, { hora: '' }, { fi: '06/01/2027' },
  ])('1: after a decision, any change in the entry asks again (M5, m6): %o', async (change) => {
    allow(false); kids = [{ title: 'Contes', guid: '7', desc: 'Conta contes.' }, other]; await run(); await editor('Contes');
    kids[0] = { ...kids[0], desc: '  Conta   contes. ' }; await run(D2); expect(await on('Contes'), 'only spaces').toHaveLength(1);
    kids[0] = { ...kids[0], ...change }; await run(D3); expect(await on('Contes')).toEqual([]);
    expect((await draftOf('Contes')).issues.join()).toMatch(/Check: .*changed/);
  });
  it.each(["Avís: l'activitat es trasllada al Teatre", "ATENCIÓ: l'acte passa a les 17 h", 'Nou horari: 17 h', 'Nova data: 12 de gener', 'Nova ubicació: Teatre', "L'acte no es durà a terme", 'No es fa per mal temps', 'Aviso: nuevo lugar'])('an event that published itself: "%s" goes to the editor (M5)', async (desc) => {
    kids = [{ title: 'Contes', guid: '7' }, other]; await run(); expect(await on('Contes')).toHaveLength(1);
    kids[0].desc = desc; await run(D2); expect(await on('Contes')).toEqual([]); expect((await draftOf('Contes')).status).toBe('pending');
  });
  it('grandparents and attention are not notices', async () => {
    kids = [{ title: 'Berenar amb avis i àvies', desc: "Capta l'atenció de tots els avis." }]; await run(); expect(await on('Berenar')).toHaveLength(1);
  });
  it('2: what the source says now is kept next to what the editor wrote (M1)', async () => {
    const { differences } = await lib();
    kids = [{ title: 'Contes', guid: '7' }, other]; await run(); await editor('Contes'); expect(differences(await draftOf('Contes'))).toEqual([]);
    kids[0] = { ...kids[0], hora: '17:00', lloc: 'Teatre Nou', x: '2,0400' }; await run(D2);
    const d = differences(await draftOf('Contes'));
    expect(d.map((x) => [x.key, x.mine, x.theirs.map((t) => t.label)])).toEqual([['when', '2027-01-05 11:00', ['2027-01-05 17:00']], ['where', 'Plaça Barcelona', ["Teatre Nou, 3.5 km from the draft's point (41.4690, 2.0400)"]]]);
    kids[0] = { title: 'Contes', guid: '7' }; await run(D3);
    expect(differences(await draftOf('Contes')), 'and back').toEqual([]); expect((await draftOf('Contes')).issues.join()).not.toContain('17:00');
  });
  it('another spelling of the same known place is not a difference', async () => {
    const { differences } = await lib(), [place, elsewhere] = JSON.parse(readFileSync('tests/fixtures/places.json', 'utf8')); const spelled = place.aliases.at(-1); expect(spelled).not.toBe(place.name);
    const at = { x: String(place.lng), y: String(place.lat) }; kids = [{ title: 'Contes', guid: '7', lloc: spelled, ...at }, other]; await run();
    await editor('Contes', { placeName: place.name, lat: place.lat, lng: place.lng }); expect(differences(await draftOf('Contes'))).toEqual([]);
    kids[0].lloc = elsewhere.name; await run(D2); expect(differences(await draftOf('Contes')).map((x) => x.key)).toEqual(['where']);
  });
  it.each(['reject', 'correct', 'take off'].flatMap((what) => ['title', 'gone', 'down'].map((how) => [what, how])))('3: %s, then postponed without a date (%s): remembered when it returns (M3)', async (what, how) => {
    kids = [{ title: 'Contes', guid: '7' }, other]; await run(); const g = await lib();
    if (what === 'reject') await g.rejectDraft(await draftOf('Contes'), 'no', D2); else if (what === 'correct') await editor('Contes', { start: '2027-01-05T17:00' }); else await unpublish(`s-${(await draftOf('Contes')).id}`, D2);
    if (how === 'title') kids[0].title = 'AJORNAT Contes'; else if (how === 'gone') kids.shift(); else down = true;
    for (const x of ['2027-01-04', '2027-01-06', '2027-03-01']) await run(`${x}T04:00`);
    expect((await listDrafts('pending')).filter((d) => d.item.title.ca!.includes('Contes')), 'what is over does not wait in the queue').toEqual(how === 'down' ? expect.anything() : []);
    down = false; kids = [{ title: 'Contes', guid: '7', day: '19/03/2027' }, { ...other, day: '20/04/2027' }]; await run('2027-03-02T04:00'); await run('2027-03-03T04:00');
    expect(await on('Contes')).toEqual([]); expect((await draftOf('Contes')).status).toBe(what === 'reject' ? 'rejected' : 'pending');
  });
  it('an event nobody decided on is forgotten the next day, as before', async () => {
    kids = [{ title: 'Contes', guid: '7', hora: '' }, other]; await run(); expect(await listDrafts('pending')).toHaveLength(1);
    await run('2027-01-06T04:00'); expect((await listDrafts()).map((d) => d.item.title.ca)).toEqual(['Altre']);
  });
  it('no time in the feed, taken off on the last evening (M2)', async () => {
    kids = [{ title: 'Contes', guid: '7', hora: 'Matí' }, other]; await run(); await editor('Contes', { start: '2027-01-05T11:00' });
    kids.shift(); await run('2027-01-05T04:00'); expect(await on('Contes')).toEqual([]);
  });
  it('the only source is switched off (M4)', async () => {
    const file = process.env.KIDDU_SOURCES_PATH!, all = readFileSync(file, 'utf8'), j = JSON.parse(all), only = j.areas['sant-cugat'][0];
    const write = (l: unknown) => writeFileSync(file, JSON.stringify({ areas: { 'sant-cugat': l } })), tidy = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, now, tidy: true });
    try {
      for (const off of [[{ ...only, enabled: false }], [], null]) {
        for (const k of await store().list('')) await store().del(k);
        write([only]); kids = [{ title: 'Circ', guid: '8' }]; await tidy('2026-12-28T04:00'); await editor('Circ');
        write(off); await tidy(D2); expect(await on('Circ'), JSON.stringify(off)).toEqual([]); expect((await draftOf('Circ')).status).toBe('pending');
      }
    } finally { writeFileSync(file, all); }
  });
  it('taking a confirmed event off takes the confirmation back (m1)', async () => {
    const both = [{ title: 'CANCEL·LAT Contes', guid: '7' }, other]; kids = [{ title: 'Contes', guid: '7' }, other]; await run(); kids = both; await run(D2);
    const d = await draftOf('Contes'); await publishDraft({ ...d, edited: true, confirmed: true }, 'editor', D2); await run(D3); expect(await on('Contes')).toHaveLength(1);
    expect((await draftOf('Contes')).cancelledBy).toHaveLength(1);
    await unpublish(`s-${d.id}`, D3); const off = await draftOf('Contes'); expect([off.confirmed, off.cancelledBy?.length]).toEqual([undefined, 1]);
    await run('2026-12-31T04:00'); expect((await draftOf('Contes')).cancelledBy).toHaveLength(1);
  });
  it.each([true, false])('a second entry says cancelled: the first goes off and the editor is asked, once (Assel, 28 Dec, round 10 m6); decided before: %s', async (decided) => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); if (decided) await editor('Contes');
    kids.push({ title: 'CANCEL·LAT Contes', guid: '2' }); await run(D2); await run(D3);
    expect(await on('Contes')).toEqual([]); const d = await draftOf('Contes'); expect(d.status).toBe('pending'); expect(d.issues.join()).toMatch(/second entry/); expect(await listDrafts()).toHaveLength(2);
    await editor('Contes', {}, D3); await run('2026-12-31T04:00'); await run('2027-01-01T04:00'); expect(await on('Contes'), 'answered').toHaveLength(1);
    kids[2].desc = 'Ajornat fins al març'; await run('2027-01-02T04:00'); expect(await on('Contes'), 'it says something new').toEqual([]);
  });
  it('both entries are new on the same morning: nothing is shown until the editor looks', async () => {
    kids = [{ title: 'Contes', guid: '1' }, { title: 'CANCEL·LAT Contes', guid: '2' }, other]; await run(); expect(await on('Contes')).toEqual([]); expect((await draftOf('Contes')).status).toBe('pending');
  });
  it('gone from the feed, but an editor publishes it: it stays until the feed says something new', async () => {
    kids = [{ title: 'Contes', guid: '7' }, other]; await run(); kids.shift(); await run(D2); expect((await draftOf('Contes')).status).toBe('withdrawn');
    await editor('Contes', {}, D2); await run(D3); await run('2026-12-31T04:00'); expect(await on('Contes')).toHaveLength(1);
    kids.push({ title: 'CANCEL·LAT Contes', guid: '7' }); await run('2027-01-01T04:00'); expect(await on('Contes')).toEqual([]);
    const d = await draftOf('Contes'); await publishDraft({ ...d, edited: true, confirmed: true }, 'editor', D2); await run('2027-01-02T04:00'); expect(await on('Contes')).toHaveLength(1);
    kids.pop(); await run('2027-01-03T04:00'); expect(await on('Contes'), 'confirmed although cancelled, then gone: that is new').toEqual([]);
  });
  it('a second entry just like one an editor took off waits for the editor', async () => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); await unpublish(`s-${(await draftOf('Contes')).id}`, D2);
    kids.push({ title: 'Contes', guid: '2' }); await run(D2); await run(D3); expect(await on('Contes')).toEqual([]);
  });
});

/** Independent review round 10. */
describe('the review form and feeds with a word filter', () => {
  const lib = () => import('../../lib/gathering');
  const editor = async (title: string, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => { const d = await draftOf(title); await publishDraft({ ...d, edited: true, item: { ...d.item, ...change } }, 'editor', now); };
  const reis = { title: 'Reis', guid: 'r', day: '20/02/2027' }, other = { title: 'Altre', guid: 'o', day: '20/02/2027' };
  it('renamed out of the word filter: the editor is asked, and later moves are still heard (M2)', async () => {
    read('town'); town = [{ title: 'Taller infantil', guid: '7', tipus: 'Altres' }, reis]; await run(); await editor('Taller');
    town[0].title = 'Taller de nadal'; await run(D2);
    let d = await draftOf('Taller'); expect([d.status, d.sources[0].says?.title]).toEqual(['pending', 'Taller de nadal']);
    await editor('Taller', {}, D2); await run(D3); expect(await on('Taller')).toHaveLength(1);
    town[0] = { ...town[0], day: '04/01/2027', hora: '17:00', lloc: 'Teatre Nou' }; await run('2026-12-31T04:00');
    expect(await on('Taller')).toEqual([]); d = await draftOf('Taller'); expect(d.sources[0].says?.start).toBe('2027-01-04T17:00');
  });
  it('nobody decided, and its new title is not one for families by the filter: the editor is asked, new ones stay out', async () => {
    read('town'); town = [{ title: 'Taller infantil', guid: '7', tipus: 'Altres' }, reis]; await run(); town[0].title = 'Taller de vins'; town.push({ title: 'Ple municipal', guid: '9', tipus: 'Altres' }); await run(D2); await run(D3);
    expect(await shown()).toEqual(['Reis']); const d = await draftOf('Taller'); expect(d.status).toBe('pending'); expect(d.issues.join()).toMatch(/still for families/); expect(await draftOf('Ple')).toBeUndefined();
    town[0].title = 'Taller infantil'; await run('2026-12-31T04:00'); expect(await on('Taller')).toHaveLength(1);
  });
  it('without a time, a changed last day is shown and can be taken; the clock time an editor filled in stays (M3)', async () => {
    const { differences, takeTheirs } = await lib();
    kids = [{ title: 'Pessebre', guid: '7', day: '02/01/2027', fi: '08/01/2027', hora: 'Matins' }, other]; await run(); await editor('Pessebre', { start: '2027-01-02T10:00', end: '2027-01-08T13:00' });
    expect(differences(await draftOf('Pessebre')), 'only the time was filled in').toEqual([]);
    kids[0].fi = '05/01/2027'; await run(D2); const d = await draftOf('Pessebre'), [when] = differences(d);
    expect(when.key).toBe('when'); expect(when.theirs[0].label).toContain('2027-01-05'); expect(when.theirs[0].label).toContain('10:00'); expect(d.sources[0].excerpt).toContain('05/01/2027');
    takeTheirs(d, 'when', when.theirs[0].says); expect([d.item.start, d.item.end]).toEqual(['2027-01-02T10:00', '2027-01-05T13:00']); expect(differences(d)).toEqual([]);
  });
  it('an old page notices a second change of only the last day or the point (M4)', async () => {
    const { seenOf } = await lib(); kids = [{ title: 'Expo', guid: '7', day: '02/01/2027', fi: '08/01/2027' }, other]; await run(); await editor('Expo');
    kids[0].fi = '09/01/2027'; await run(D2); const page = seenOf(await draftOf('Expo'));
    await run('2026-12-29T05:00'); expect(seenOf(await draftOf('Expo')), 'nothing changed').toBe(page);
    kids[0].fi = '03/01/2027'; await run(D3); const second = seenOf(await draftOf('Expo')); expect(second).not.toBe(page);
    kids[0].x = '2,0500'; await run('2026-12-31T04:00'); expect(seenOf(await draftOf('Expo'))).not.toBe(second);
  });
  it('only the point moved: the two choices read differently, with the distance (m1)', async () => {
    const { differences } = await lib(); kids = [{ title: 'Contes', guid: '7' }, other]; await run(); await editor('Contes');
    kids[0].x = '2,0400'; await run(D2); const [w] = differences(await draftOf('Contes'));
    expect(w.theirs[0].label).not.toBe(w.mine); expect(w.theirs[0].label).toMatch(/3\.5 km/); expect(w.theirs[0].map).toContain('mlat=41.469');
  });
  it('only the text changed: the old text is kept, and a notice is named (m2)', async () => {
    kids = [{ title: 'Contes', guid: '7', desc: 'Conta contes.' }, other]; await run(); await editor('Contes'); kids[0].desc = 'Conta contes. Nou horari: 17 h'; await run(D2);
    const d = await draftOf('Contes'); expect(d.issues.join()).toMatch(/only the text/); expect(d.issues.join()).toMatch(/mentions a cancellation or a change/);
    const { newParts } = await lib(); const s = d.sources[0], before = d.read?.[s.url];
    expect(before).toContain('Conta contes.'); expect(newParts(s.excerpt, before).filter((x) => x.fresh).map((x) => x.text.trim())).toEqual(['Nou horari: 17 h']);
    await editor('Contes', {}, D2); expect((await draftOf('Contes')).issues).toEqual([]); await run(D3); expect(await on('Contes')).toHaveLength(1);
  });
  it('"and back again" only when the source did go back (m3, m8)', async () => {
    const { decide, saveDraft } = await lib(); kids = [{ title: 'Contes', guid: '7' }, other]; await run(); await editor('Contes');
    kids[0].hora = '17:00'; await run(D2); let d = await draftOf('Contes'); d.edited = true; decide(d); await saveDraft(d); // Save draft
    await run(D3); expect((await draftOf('Contes')).issues.join()).not.toContain('back again');
    kids[0].hora = '18:00'; await run('2026-12-31T04:00'); expect((await draftOf('Contes')).issues.join()).not.toContain('back again');
    kids[0].hora = '17:00'; await run('2027-01-01T04:00'); d = await draftOf('Contes'); expect(d.issues.join()).toContain('back again'); expect(d.status).toBe('pending');
  });
  it('events of a source deleted from the file are forgotten too (m5)', async () => {
    const file = process.env.KIDDU_SOURCES_PATH!, all = readFileSync(file, 'utf8'), j = JSON.parse(all), tidy = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, now, tidy: true });
    allow(false); kids = [{ title: 'Contes', guid: '7' }, { title: 'Refusat', guid: '8' }]; await tidy('2026-12-28T04:00'); await (await lib()).rejectDraft(await draftOf('Refusat'), 'no', D2);
    j.areas['sant-cugat'].shift(); writeFileSync(file, JSON.stringify(j));
    try {
      await tidy('2027-01-04T04:00'); expect((await draftOf('Contes')).status, 'still coming').toBe('pending');
      await tidy('2027-01-06T04:00'); expect(await draftOf('Contes')).toBeUndefined(); expect((await draftOf('Refusat')).status, 'decisions are kept').toBe('rejected');
    } finally { writeFileSync(file, all); }
  });
  it('the town hall drops "www." from its address: decisions are still found', async () => {
    const { eventNumber } = await import('../../pipeline/feeds'); expect(eventNumber('www.santcugat.cat', '7')).toBe(eventNumber('santcugat.cat', '7')); expect(eventNumber('www.santcugat.cat', '')).toBeUndefined();
  });
  it.each(["Avís important per a tothom", 'Atenció: porteu paraigua', 'ATENCIÓN! Lleven paraguas'])('a heading "%s" goes to the editor (m8)', async (desc) => {
    kids = [{ title: 'Contes', guid: '7', desc }, other]; await run(); expect(await on('Contes')).toEqual([]);
  });
  it('what is over leaves the queue, also when an editor corrected it (m8)', async () => {
    kids = [{ title: 'Contes', guid: '7' }, other]; await run(); await editor('Contes'); kids[0].hora = '17:00'; await run(D2); expect(await listDrafts('pending')).toHaveLength(1);
    await run('2027-01-06T04:00'); expect(await listDrafts('pending')).toEqual([]); expect((await draftOf('Contes')).status).toBe('withdrawn');
  });
  it.each([{ day: '12/01/2027' }, { desc: 'Ajornat al 12 de gener' }])('confirmed although cancelled, then its cancelled entry says something new: %o (m8)', async (change) => {
    kids = [{ title: 'CANCEL·LAT Contes', guid: '7' }, other]; const was = kids; kids = [{ title: 'Contes', guid: '7' }, other]; await run(); kids = was; await run(D2);
    await publishDraft({ ...(await draftOf('Contes')), edited: true, confirmed: true }, 'editor', D2); await run(D3); expect(await on('Contes')).toHaveLength(1);
    Object.assign(kids[0], change); await run('2026-12-31T04:00'); expect(await on('Contes')).toEqual([]);
  });
});

/** Independent review round 11: one question never hides another, and "now" is what is still read. */
describe('questions to the editor', () => {
  const lib = () => import('../../lib/gathering');
  const editor = async (title: string, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => { const d = await draftOf(title); await publishDraft({ ...d, edited: true, item: { ...d.item, ...change } }, 'editor', now); };
  const other = { title: 'Altre', guid: 'o', day: '20/02/2027' }, reis = { title: 'Reis', guid: 'r', day: '20/02/2027' }, off = { title: 'CANCEL·LAT Contes', guid: '2' };
  const D4 = '2026-12-31T04:00', D5 = '2027-01-01T04:00', issues = async (t: string) => (await draftOf(t)).issues.join(' | ');
  it.each([[true, 'same day'], [true, 'a day later'], [false, 'same day'], [false, 'a day later']])('a second entry says cancelled and the first changes too (M1): decided %s, %s', async (decided, when) => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); if (decided) await editor('Contes');
    kids.push(off); if (when === 'same day') kids[0].desc = 'Porteu coixí.'; await run(D2); kids[0].desc = 'Porteu coixí.'; await run(D3); kids[0].hora = '17:00'; await run(D4); await run(D5);
    expect(await issues('Contes')).toMatch(/second entry/); if (decided) expect(await issues('Contes')).toMatch(/changed at the source/); expect(await on('Contes')).toEqual([]);
  });
  it('refused, then a second entry says cancelled: an editor who changes their mind is told', async () => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); await (await lib()).rejectDraft(await draftOf('Contes'), 'no', D2); kids.push(off); await run(D2); await run(D3);
    expect((await draftOf('Contes')).status).toBe('rejected'); expect(await issues('Contes')).toMatch(/second entry/);
  });
  it('the feed gets another address: "the source now" is the page that is read (M3)', async () => {
    const { differences, nowSays, seenOf } = await lib(), e = { title: 'Taller infantil', guid: '7' };
    kids = [{ ...e }, other]; await run(); await editor('Taller'); read('town'); town = [{ ...e }, reis];
    await run(D2); expect(await on('Taller'), 'nothing changed').toHaveLength(1); town[0].hora = '17:00'; await run(D3); await editor('Taller', { start: '2027-01-05T17:00' }, D3); await run(D4); expect(await on('Taller')).toHaveLength(1);
    town[0].desc = 'Porteu coixí.'; await run(D5); const d = await draftOf('Taller'); expect(differences(d)).toEqual([]); expect(nowSays(d)).not.toContain('11:00'); expect(d.sources).toHaveLength(1); expect(seenOf(d)).toBeTruthy();
  });
  it('an event no page lists any more because its feed was switched off: the draft says so, waiting or taken off', async () => {
    const file = process.env.KIDDU_SOURCES_PATH!, all = readFileSync(file, 'utf8'), j = JSON.parse(all), tidy = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, now, tidy: true });
    kids = [{ title: 'Contes', guid: '7' }, { title: 'Circ', guid: '8' }, other]; await tidy('2026-12-28T04:00'); await unpublish(`s-${(await draftOf('Contes')).id}`, D2); kids.splice(1, 1); await tidy(D2);
    expect((await draftOf('Circ')).status).toBe('withdrawn'); j.areas['sant-cugat'][0].enabled = false; writeFileSync(file, JSON.stringify(j));
    try {
      await tidy(D3); expect([(await draftOf('Contes')).unread, (await draftOf('Circ')).unread]).toEqual([true, true]); expect(await issues('Contes')).toMatch(/no longer read/); expect((await draftOf('Circ')).status).toBe('withdrawn');
      writeFileSync(file, all); await tidy(D4); expect((await draftOf('Contes')).unread).toBeUndefined(); expect(await issues('Contes')).not.toMatch(/no longer read/);
    } finally { writeFileSync(file, all); }
  });
  it('a new question on a published event names the older notice too', async () => {
    kids = [{ title: 'Contes', guid: '1', desc: 'Avís: nou horari 17 h' }, other]; await run(); await editor('Contes'); await run(D2); expect(await on('Contes')).toHaveLength(1);
    kids.push(off); await run(D3); expect(await issues('Contes')).toMatch(/second entry/); expect(await issues('Contes')).toMatch(/mentions/);
  });
  it.each(['take off', 'reject'])('answered, then %s: the open warnings are named again at once', async (how) => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); kids[0].desc = 'Avís: nou horari 17 h'; kids.push(off); await run(D2); expect(await issues('Contes')).toMatch(/mentions/); expect(await issues('Contes')).toMatch(/second entry/);
    await editor('Contes', {}, D2); expect(await issues('Contes')).toBe(''); if (how === 'reject') await (await lib()).rejectDraft(await draftOf('Contes'), 'no', D2); else await unpublish(`s-${(await draftOf('Contes')).id}`, D2);
    expect(await issues('Contes')).toMatch(/mentions/); expect(await issues('Contes')).toMatch(/second entry/); expect(await issues('Altre')).toBe('');
  });
  it('the source\'s version of the place brings its town', async () => {
    const { differences, takeTheirs } = await lib(); kids = [{ title: 'Contes', guid: '7' }, other]; await run(); await editor('Contes', { town: 'Rubí', placeName: 'Teatre', lat: 41.49, lng: 2.03 }); kids[0].lloc = 'Pl. Nova'; await run(D2);
    const d = await draftOf('Contes'), w = differences(d).find((x) => x.key === 'where')!; takeTheirs(d, 'where', w.theirs[0].says); expect([d.item.placeName, d.item.town]).toEqual(['Pl. Nova', 'Sant Cugat del Vallès']);
  });
});

/** Independent review round 12. Assel, 28 Dec 2026: one feed per town; similar second "cancelled" entries on the same day are asked about. */
describe('one feed per town', () => {
  const lib = () => import('../../lib/gathering');
  const editor = async (title: string, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => { const d = await draftOf(title); await publishDraft({ ...d, edited: true, item: { ...d.item, ...change } }, 'editor', now); };
  const tidy = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, now, tidy: true }), issues = async (t: string) => (await draftOf(t)).issues.join(' | ');
  const other = { title: 'Altre', guid: 'o', day: '20/02/2027' }, D4 = '2026-12-31T04:00', D5 = '2027-01-01T04:00', D6 = '2027-01-02T04:00';
  it('a second feed is not read, also not by hand, and the dashboard says why (M1-M3)', async () => {
    const e = { title: 'Contes', guid: '1' }; read('kids', 'town'); kids = [{ ...e, hora: '17:00' }, other]; town = [{ ...e }, { title: 'Reis', guid: 'r' }];
    const r = await run(); expect(await on('Contes')).toEqual(['2027-01-05T17:00']); expect(await shown()).not.toContain('Reis');
    const second = r.sources.find((x) => x.id === 'town')!; expect(second.status).toBe('error'); expect(second.error).toMatch(/one feed/);
    down = true; await run(D2); down = false; expect(await on('Contes')).toEqual(['2027-01-05T17:00']);
    await runPipeline({ area: 'sant-cugat', ai: false, now: D3, only: 'town' }); expect(await on('Contes')).toEqual(['2027-01-05T17:00']); expect(await shown()).not.toContain('Reis');
  });
  it('the whole agenda: everything of the category for children, and other events by the words in the title', async () => {
    read('town'); town = [{ title: 'Titelles sense paraules' }, { title: 'Va x Tu, taller' }, { title: "Cavalcada dels Reis d'Orient", tipus: 'Populars i tradicionals' }, { title: 'Jazz', tipus: 'Música' }, { title: 'Va x Tu infantil', tipus: 'Cursos i tallers' }];
    await run(); expect(await shown()).toEqual(["Cavalcada dels Reis d'Orient", 'Titelles sense paraules', 'Va x Tu, taller']);
  });
  it('leaves the category for children: the editor is asked', async () => {
    read('town'); town = [{ title: 'Titelles', guid: '1' }, other]; await run(); expect(await on('Titelles')).toHaveLength(1);
    town[0].tipus = 'Teatre i dansa'; await run(D2); expect(await on('Titelles')).toEqual([]); expect(await issues('Titelles')).toMatch(/still for families/);
  });
  it('from the children page to the whole agenda: every decision stays, nothing is asked twice', async () => {
    const all = ['Publicat', 'Corregit', 'Refusat', 'Tret', 'Ningu'].map((title, n) => ({ title, guid: `${n}` })); kids = [...all, other]; await tidy('2026-12-28T04:00');
    await editor('Publicat'); await editor('Corregit', { start: '2027-01-05T12:00' }); await (await lib()).rejectDraft(await draftOf('Refusat'), 'no', '2026-12-28T09:00'); await unpublish(`s-${(await draftOf('Tret')).id}`, '2026-12-28T09:00');
    const before = await shown(), start = await on('Corregit'); read('town'); town = [...all.map((x) => ({ ...x })), other, { title: 'Ple municipal', tipus: 'Altres', guid: '9' }];
    for (const d of [D2, D3]) { await tidy(d); expect(await shown()).toEqual(before); expect(await on('Corregit')).toEqual(start); expect(await listDrafts()).toHaveLength(6); expect((await listDrafts()).flatMap((x) => x.issues)).toEqual([]); }
  });
  it.each<[Partial<Ev>, string]>([[{ hora: '11:00' }, 'back to the first time'], [{ hora: '17:00', desc: 'Porteu coixí.' }, 'another text'], [{ hora: '18:00' }, 'a third time']])('on the morning of a new address: %o, %s, is asked (M4)', async (now) => {
    const e = { title: 'Contes', guid: '1' }; kids = [{ ...e }, other]; await run(); await editor('Contes'); kids[0].hora = '17:00'; await run(D2); await editor('Contes', { start: '2027-01-05T17:00' }, D2); await run(D3); expect(await on('Contes')).toHaveLength(1);
    read('town'); town = [{ ...e, ...now }, other]; await run(D4); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/changed at the source/);
  });
  it.each([true, false])('the town hall drops it while a web page still lists it: off, and the editor is asked (M2, M3); decided before: %s', async (decided) => {
    const { saveDraft } = await lib(), page = JSON.parse(sourcesFile).areas['sant-cugat'].find((x: { id: string }) => x.id === 'page').url;
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); if (decided) await editor('Contes');
    const d = await draftOf('Contes'); d.sources.push({ sourceId: 'page', url: page, excerpt: 'Contes', fetchedAt: D2 }); await saveDraft(d); kids.shift(); await run(D2); await run(D3);
    expect(await on('Contes')).toEqual([]); expect((await draftOf('Contes')).status).toBe('pending'); expect(await issues('Contes')).toMatch(/no longer lists it/);
    await editor('Contes', {}, D3); await run(D4); expect(await on('Contes'), 'answered').toHaveLength(1);
  });
  it('dropped by the town hall, then read by hand from a web page: not published by itself (M3)', async () => {
    const x = { kind: 'event', title: 'Contes', summary: '', language: 'ca', themes: ['fun'], ageMin: null, ageMax: null, price: null, isFree: null, indoor: true, start: '2027-01-05T11:00', end: null, placeName: 'Plaça Barcelona', address: null, town: null, bookingUrl: null, evidence: { title: null, date: null, price: null, age: null, place: null } };
    const extractor = { extract: async () => ({ ok: true, data: { items: [x] }, usage: { input: 0, output: 0 } }) } as never;
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); kids.shift(); await run(D2); expect((await draftOf('Contes')).status).toBe('withdrawn');
    for (const d of [D3, D4]) { await runPipeline({ area: 'sant-cugat', now: d, only: 'page', extractor }); expect(await on('Contes')).toEqual([]); expect((await listDrafts()).length).toBe(2); expect(await issues('Contes')).toMatch(/another page still does/); }
  });
  it.each([['Contes. Cancel·lat per pluja', {}], ['ACTE CANCEL·LAT: Contes', {}], ['CANCEL·LAT Contes', { hora: '' }], ['CANCEL·LAT Contes', { lloc: '' }], ['CANCEL·LAT Contes', { lloc: 'Teatre Nou', hora: '12:00' }]])('a second entry "%s" %o on the same day: the first goes off, asked once (m1)', async (title, more) => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); await editor('Contes'); kids.push({ title, guid: '2', ...more }); await run(D2);
    expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/second entry/); await editor('Contes', {}, D2); await run(D3); await run(D4); expect(await on('Contes')).toHaveLength(1);
  });
  it('the longer title is the one still listed (m1)', async () => {
    kids = [{ title: 'Contes a la plaça', guid: '1' }, other]; await run(); kids.push({ title: 'CANCEL·LAT: Contes', guid: '2' }); await run(D2); expect(await on('Contes')).toEqual([]);
  });
  it.each([['CANCEL·LAT Contes', { day: '06/01/2027' }], ['CANCEL·LAT Conte', {}], ['CANCEL·LAT', {}], ['CANCEL·LAT Circ', {}]])('"%s" %o says nothing about the first (m1)', async (title, more) => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); kids.push({ title, guid: '2', ...more }); await run(D2); expect(await on('Contes')).toHaveLength(1);
  });
  it('two screenings on one day are two events: one is cancelled, the other stays (m1)', async () => {
    kids = [{ title: 'Neva', guid: '1', hora: '12:00' }, { title: 'Neva', guid: '2', hora: '16:00' }, other]; await run(); expect(await on('Neva')).toHaveLength(2);
    kids[1].title = 'CANCEL·LAT Neva'; await run(D2); await run(D3); expect(await on('Neva')).toEqual(['2027-01-05T12:00']);
  });
  it('an answered second entry is named again when the event comes back to the queue, while it is still listed', async () => {
    kids = [{ title: 'Contes', guid: '1' }, other, { title: 'CANCEL·LAT Contes', guid: '2' }]; await run(); await editor('Contes'); await run(D2); expect(await on('Contes')).toHaveLength(1);
    kids[0].desc = 'Porteu coixí.'; await run(D3); expect(await issues('Contes')).toMatch(/changed at the source.*second entry|second entry.*changed at the source/);
    await editor('Contes', {}, D3); kids.pop(); await run(D4); kids[0].desc = ''; await run(D5); expect(await issues('Contes')).toMatch(/changed at the source/); expect(await issues('Contes')).not.toMatch(/second entry/);
    await editor('Contes', {}, D5); kids.push({ title: 'CANCEL·LAT Contes', guid: '2' }); await run(D6); expect(await issues('Contes'), 'cancelled again is news').toMatch(/second entry/);
  });
  it('a feed switched off for a day and on again: what an editor published waits with a reason, the rest is back at once (m2)', async () => {
    kids = [{ title: 'Contes', guid: '1' }, { title: 'Circ', guid: '2' }, other]; await tidy('2026-12-28T04:00'); await editor('Contes'); read(); await tidy(D2); expect(await shown()).toEqual([]);
    read('kids'); await tidy(D3); expect(await shown()).toEqual(['Altre', 'Circ']); expect(await issues('Contes')).toMatch(/read again/); expect(await issues('Contes')).not.toMatch(/no longer read/); expect((await draftOf('Contes')).unread).toBeUndefined();
    await editor('Contes', {}, D3); await tidy(D4); expect(await on('Contes')).toHaveLength(1); expect(await issues('Contes')).toBe('');
  });
  it('another address on the day after an event: nobody is asked about what is over', async () => {
    kids = [{ title: 'Contes', guid: '1', day: '28/12/2026' }, { title: 'Circ', guid: '2' }, other]; await tidy('2026-12-28T04:00'); await editor('Contes'); read('town'); town = kids.slice(1); await tidy(D2);
    expect((await draftOf('Contes')).status).toBe('published'); expect(await listDrafts('pending')).toEqual([]);
  });
  it('the feed is switched off while a notice waits: both are named', async () => {
    kids = [{ title: 'Contes', guid: '1', desc: 'Avís: nou horari 17 h' }, other]; await tidy('2026-12-28T04:00'); expect(await issues('Contes')).toMatch(/mentions/); read(); await tidy(D2); await tidy(D3);
    expect(await issues('Contes')).toMatch(/mentions/); expect(await issues('Contes')).toMatch(/no longer read/);
  });
  it('refused, then dropped by the town hall: an editor who changes their mind is told, until it is listed again', async () => {
    kids = [{ title: 'Contes', guid: '1' }, other]; await run(); await (await lib()).rejectDraft(await draftOf('Contes'), 'no', D2); const gone = kids.shift()!; await run(D2); await run(D3);
    expect((await draftOf('Contes')).status).toBe('rejected'); expect(await issues('Contes')).toMatch(/no longer lists it/); await editor('Contes', {}, D3); await run(D4); expect(await on('Contes'), 'the editor knew').toHaveLength(1);
    await (await lib()).rejectDraft(await draftOf('Contes'), 'no', D4); kids.push(gone); await run(D5); expect(await issues('Contes')).toBe(''); expect((await draftOf('Contes')).status).toBe('rejected');
  });
  it('switched on again, but down that morning: it says so and nothing is public until it was read (m2)', async () => {
    kids = [{ title: 'Contes', guid: '1' }, { title: 'Circ', guid: '2' }, other]; await tidy('2026-12-28T04:00'); await editor('Contes'); read(); await tidy(D2); read('kids'); down = true; await tidy(D3);
    expect(await shown()).toEqual([]); expect(await issues('Contes')).toMatch(/read again/); down = false; await tidy(D4); expect(await shown()).toEqual(['Altre', 'Circ']);
  });
});

/** Independent review round 13: the feed of a town is one source whatever its address; what a web page says waits for the editor. */
describe('one feed, whatever its address', () => {
  const lib = () => import('../../lib/gathering');
  const editor = async (title: string, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => { const d = await draftOf(title); await publishDraft({ ...d, edited: true, confirmed: d.cancelledBy?.length ? true : undefined, item: { ...d.item, ...change } }, 'editor', now); };
  const tidy = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, now, tidy: true }), issues = async (t: string) => (await draftOf(t)).issues.join(' | ');
  const other = { title: 'Altre', guid: 'o', day: '20/02/2027' }, contes = { title: 'Contes', guid: '1' }, D1 = '2026-12-28T04:00', D4 = '2026-12-31T04:00', D5 = '2027-01-01T04:00';
  const web = async (now: string, start = '2027-01-05T11:00', price: number | null = null, placeName = 'Plaça Barcelona') => {
    const x = { kind: 'event', title: 'Contes', summary: '', language: 'ca', themes: ['fun'], ageMin: null, ageMax: null, price, isFree: null, indoor: true, start, end: null, placeName, address: null, town: null, bookingUrl: null, evidence: { title: 'x', date: 'x', price: null, age: null, place: null } };
    town = [{ title: `x ${now}` }]; await runPipeline({ area: 'sant-cugat', now, only: 'page', extractor: { extract: async () => ({ ok: true, data: { items: [x] }, usage: { input: 0, output: 0 } }) } as never });
  };
  it.each([[true, 'published'], [false, 'published'], [true, 'waiting'], [false, 'waiting']])('published while its feed was off, dropped by the feed at its new address (M1); a day off: %s, %s', async (off, then) => {
    kids = [{ ...contes }, other]; await tidy(D1); await editor('Contes'); if (off) { read(); await tidy(D2); if (then === 'published') await editor('Contes', {}, D2); }
    read('town'); town = [other]; await tidy(D3); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/no longer lists it/); expect((await draftOf('Contes')).unread).toBeUndefined();
    await editor('Contes', {}, D3); await tidy(D4); expect(await on('Contes'), 'the editor answered').toHaveLength(1); town = [{ ...contes, hora: '17:00' }, other]; await tidy(D5); expect(await on('Contes')).toEqual([]);
  });
  it('a new address that cannot be read on its first morning is like any morning without the feed', async () => {
    const { differences } = await lib(); kids = [{ ...contes, hora: '17:00' }, other]; await tidy(D1); await editor('Contes', { start: '2027-01-05T11:00' }); read('town'); town = [{ ...contes }, other]; townDown = true; await tidy(D2);
    expect(await shown()).toEqual(['Altre', 'Contes']); expect(await issues('Contes')).toBe(''); townDown = false; await tidy(D3); expect(await issues('Contes')).toMatch(/changed at the source/); const d = await draftOf('Contes'); expect(differences(d)).toEqual([]); expect(d.sources).toHaveLength(1);
  });
  it('a new address that lists hardly anything: every event it does not list goes to the editor, none stays public in silence', async () => {
    kids = [...many(12).map((e, n) => ({ ...e, guid: `${n}` })), other]; await tidy(D1); expect(await shown()).toHaveLength(13); read('town'); town = [other]; await tidy(D2); expect(await shown()).toEqual(['Altre']); expect(await listDrafts('pending')).toHaveLength(12);
    town = kids; await tidy(D3); expect(await shown(), 'listed after all').toHaveLength(13);
  });
  it('what the new address does not list waits, and hides no cancellation the mornings after', async () => {
    kids = [...many(12).map((e, n) => ({ ...e, guid: `${n}` })), { ...contes, guid: 'c' }, other]; await tidy(D1); await editor('Contes'); read('town'); town = [{ ...contes, guid: 'c' }, other]; await tidy(D2); expect(await listDrafts('pending')).toHaveLength(12);
    town = [other]; const r = await tidy(D3); expect(r.sources.filter((x) => /missing/.test(x.error ?? ''))).toEqual([]); expect(await on('Contes')).toEqual([]); expect(await listDrafts('pending'), 'still asked').toHaveLength(12);
  });
  it.each([true, false])('cancelled in the title at the old address, listed as usual at the new one: the same feed takes it back; decided before: %s', async (decided) => {
    kids = [{ ...contes }, other]; await tidy(D1); if (decided) await editor('Contes'); kids[0].title = 'CANCEL·LAT Contes'; await tidy(D2); expect(await on('Contes')).toEqual([]);
    read('town'); town = [{ ...contes }, other]; await tidy(D3); expect(await on('Contes')).toHaveLength(decided ? 0 : 1); if (decided) expect(await issues('Contes')).toMatch(/lists it again/);
  });
  it('confirmed although cancelled: a new address that says the same asks nothing (m1)', async () => {
    kids = [{ ...contes }, other]; await tidy(D1); kids[0].title = 'CANCEL·LAT Contes'; await tidy(D2); await editor('Contes', {}, D2); await tidy(D3); read('town'); town = kids; await tidy(D4); expect(await on('Contes')).toHaveLength(1);
  });
  it('an address on another site: still the feed of this town', async () => {
    kids = [{ ...contes }, { title: 'Circ', guid: '2' }, other]; await tidy(D1); await editor('Contes'); await editor('Circ'); const j = JSON.parse(sourcesFile), l = j.areas['sant-cugat']; l[0].id = 'nou'; l[0].url = l[0].url.replace('localhost', '127.0.0.1'); writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify(j));
    kids.splice(1, 1); await tidy(D2); expect(await on('Contes')).toHaveLength(1); expect(await on('Circ')).toEqual([]); expect(await issues('Circ')).toMatch(/no longer lists it/); expect(await listDrafts()).toHaveLength(3);
  });
  it.each([['the same address', false], ['a new address', true]])('dropped by the feed, then read by hand from a web page: %s (M2a)', async (_, moved) => {
    kids = [{ ...contes }, other]; await tidy(D1); kids.shift(); await tidy(D2); if (moved) { read('town'); town = [other]; await tidy(D3); } await web(D4); await web(D5); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/another page still does/);
  });
  it.each(['dropped on the morning of a new address', 'its feed is switched off', 'still listed'])('a notice, then a web page read by hand: %s (M2b)', async (how) => {
    kids = [{ ...contes, desc: 'Avís: es trasllada a dijous' }, other]; await tidy(D1); if (how.startsWith('its')) read(); else if (how.startsWith('dropped')) { read('town'); town = [other]; }
    if (how !== 'still listed') await tidy(D2); await web(D3); await web(D4); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/mentions a cancellation/); expect(await listDrafts()).toHaveLength(2);
  });
  it('a notice an editor accepted, a web page read by hand, then the feed is switched off: the notice is named again', async () => {
    kids = [{ ...contes, desc: 'Avís: es trasllada a dijous' }, other]; await tidy(D1); await editor('Contes'); await web(D2); read(); await tidy(D3);
    expect(await issues('Contes')).toMatch(/no longer read/); expect(await issues('Contes')).toMatch(/mentions a cancellation/);
  });
  it('the feed moved it and the web page is behind: one event is public, the other waits and says why (M2c)', async () => {
    kids = [{ ...contes }, other]; await tidy(D1); kids[0].hora = '17:00'; await tidy(D2); await web(D3); expect(await on('Contes')).toEqual(['2027-01-05T17:00']); await web(D4); expect(await on('Contes')).toEqual(['2027-01-05T17:00']);
    const w = (await listDrafts('pending')); expect(w).toHaveLength(1); expect(w[0].issues.join()).toMatch(/web page/);
  });
  it('only on a web page, at a place Kiddu knows: nothing is missing, and still it waits', async () => {
    kids = [other]; await tidy(D1); await web(D2, undefined, null, 'Biblioteca de prova'); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toBe("Check: read from a web page, not from the town hall's feed");
  });
  it('first on a web page, then in the feed: the feed publishes it; the web page never changes what the feed said', async () => {
    kids = [other]; await tidy(D1); await web(D2); expect(await on('Contes'), 'first reading').toEqual([]); kids = [{ ...contes, desc: 'Preu: 7 €' }, other]; await tidy(D3); expect(await on('Contes')).toHaveLength(1);
    await web(D4, undefined, 3); const i = (await listItems()).find((x) => x.title.ca === 'Contes')!; expect(i.price).toBe(7); expect((await draftOf('Contes')).item.price).toBe(7); expect(await listDrafts()).toHaveLength(2);
  });
  it('a town that had only web pages gets a feed: what waits from a web page keeps waiting', async () => {
    allow(false); const j = JSON.parse(sourcesFile); j.areas['sant-cugat'] = j.areas['sant-cugat'].filter((x: { type: string }) => x.type !== 'rss'); writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify(j));
    await web(D1); expect(await listDrafts('pending')).toHaveLength(1); allow(true); kids = [other]; read('kids'); await tidy(D2); await web(D3); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/web page/);
  });
  it('off, and still on a web page that is switched on: nobody reads the town hall, so the editor is asked', async () => {
    kids = [{ ...contes }, other]; await tidy(D1); await web(D1); expect(await on('Contes')).toHaveLength(1); read(); await tidy(D2); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/no longer read/); expect((await draftOf('Contes')).unread).toBe(true);
  });
  it('an event an editor decided on leaves the category for children: asked once, and not when it comes back (m2)', async () => {
    read('town'); town = [{ ...contes }, other]; await tidy(D1); await editor('Contes'); town[0].tipus = 'Conferències'; await tidy(D2); expect(await on('Contes')).toEqual([]); expect(await issues('Contes')).toMatch(/still for families/); expect(await issues('Contes')).toMatch(/left the filter/);
    await editor('Contes', {}, D2); await tidy(D3); expect(await on('Contes')).toHaveLength(1); town[0].tipus = 'Infantils'; await tidy(D4); expect(await on('Contes')).toHaveLength(1);
  });
  describe('a new address that cannot be read (round 18 M2)', () => {
    const at = (day: string, time: string) => tidy(`${day}T${time}`);
    /** Contes: an editor decided. Altre: published by itself. The address changes in the afternoon of the 28th. */
    const moved = async () => { kids = [{ ...contes }, other]; await tidy(D1); await editor('Contes'); read('town'); town = [{ ...contes }, other]; townDown = true; };
    it('a day later still not: every event goes off and the editor is told why, until it is read', async () => {
      await moved(); await at('2026-12-28', '17:00'); await at('2026-12-29', '05:23'); await at('2026-12-29', '06:52');
      expect(await shown(), 'one bad morning is not enough').toEqual(['Altre', 'Contes']);
      await at('2026-12-30', '05:23'); expect(await shown(), 'nobody would notice a cancellation').toEqual([]);
      for (const t of ['Contes', 'Altre']) { expect(await issues(t)).toMatch(/no longer read/); expect((await draftOf(t)).unread).toBe(true); }
      await at('2026-12-31', '05:23'); expect(await issues('Contes'), 'still not read').toMatch(/no longer read/); expect(await issues('Contes')).not.toMatch(/read again/);
      townDown = false; await at('2026-12-31', '06:52'); expect(await shown(), 'what was published by itself comes back by itself').toEqual(['Altre']);
      expect(await issues('Contes')).toMatch(/read again/); expect((await draftOf('Contes')).unread).toBeUndefined();
    });
    it('the site itself can never read the feed, the morning job can: a good new address takes nothing off', async () => {
      await moved(); await at('2026-12-28', '17:00'); await at('2026-12-29', '05:23'); townDown = false; await at('2026-12-29', '06:52'); townDown = true;
      for (const d of ['30', '31']) { await at(`2026-12-${d}`, '05:23'); await at(`2026-12-${d}`, '06:52'); }
      expect(await shown()).toEqual(['Altre', 'Contes']); expect(await issues('Contes')).toBe('');
    });
    it('a mistake in the address, repaired: still told that nobody reads it, until somebody does', async () => {
      await moved(); await at('2026-12-28', '17:00'); await at('2026-12-30', '05:23');
      const j = JSON.parse(readFileSync(process.env.KIDDU_SOURCES_PATH!, 'utf8')); j.areas['sant-cugat'][1].url += '?ok'; writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify(j));
      await at('2026-12-30', '17:00'); expect(await issues('Contes')).toMatch(/no longer read/); expect(await issues('Contes')).not.toMatch(/read again/);
      townDown = false; await at('2026-12-31', '06:52'); expect(await shown()).toEqual(['Altre']);
    });
  });
  describe('the map is not the feed of the town (round 18 m3)', () => {
    const museums = (...names: string[]) => names.map((name, n) => ({ type: 'node', id: 100 + n, lat: 41.47 + n / 100, lon: 2.08, tags: { tourism: 'museum', name } })), all = ['Museu U', 'Museu Dos', 'Museu Tres'];
    const map = (change: Record<string, unknown>) => { const j = JSON.parse(readFileSync(process.env.KIDDU_SOURCES_PATH!, 'utf8')); Object.assign(j.areas['sant-cugat'][3], change); writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify(j)); };
    const places = async () => (await listItems()).filter((i) => i.type === 'place').map((i) => i.title.ca);
    it('switched off for some days and on again: its places are back the same day', async () => {
      kids = [other]; osm = museums(...all); await tidy(D1); expect(await places()).toHaveLength(3);
      map({ enabled: false }); await tidy(D2); expect(await places()).toEqual([]);
      map({ enabled: true }); await tidy('2027-01-08T09:00'); expect(await places()).toHaveLength(3);
    });
    it('a place that was missing once, then the map service at another address: it is back, and stays', async () => {
      kids = [other]; osm = museums(...all); await tidy(D1); osm = museums('Museu U', 'Museu Dos'); await tidy('2027-01-04T04:00'); expect(await places()).toHaveLength(2);
      const url = JSON.parse(sourcesFile).areas['sant-cugat'][3].url; map({ url: `${url}?second` }); await tidy('2027-01-05T04:00');
      osm = museums(...all); await tidy('2027-01-12T04:00'); await tidy('2027-01-13T04:00'); expect(await places()).toHaveLength(3);
      expect((await draftOf('Tres')).sources.map((x) => x.url), 'never the town hall').toEqual([`${url}?second`]);
    });
  });
  it('the old feed left in the file as a second one: what is over leaves the queue (m3)', async () => {
    allow(false); kids = [{ title: 'Vell', guid: '1', day: '30/12/2026' }, other]; await tidy(D1); const j = JSON.parse(sourcesFile), l = j.areas['sant-cugat']; l[1].enabled = true; [l[0], l[1]] = [l[1], l[0]]; writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify(j)); town = [other];
    await tidy(D2); await tidy('2027-01-20T04:00'); expect(await draftOf('Vell')).toBeUndefined();
  });
});
