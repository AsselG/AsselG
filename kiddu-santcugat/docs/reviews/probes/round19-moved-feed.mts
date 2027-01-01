// Round 19: what a change of the feed's address, and a moved place, do to what families see. Made-up feed and map on localhost, a store of its own.
// Run in kiddu-santcugat of the version to test (npm ci, npm run config):  npx tsx --conditions=react-server <this file>
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'round19-')), here = process.cwd();
for (const k of ['KIDDU_BLOBS_SITE_ID', 'KIDDU_BLOBS_TOKEN']) delete process.env[k];
Object.assign(process.env, { KIDDU_STORE_DIR: path.join(dir, 'store'), KIDDU_TEST_HOOKS: '1', KIDDU_PLACES_PATH: "tests/fixtures/places.json", KIDDU_SOURCES_PATH: path.join(dir, 's.json'),
  KIDDU_SITE_OVERRIDES: JSON.stringify({ publishing: { auto_publish: true }, pipeline: { request_delay_ms: 0 } }) });
const { runPipeline } = await import(`${here}/pipeline/run.ts`), G = await import(`${here}/lib/gathering.ts`), { store } = await import(`${here}/lib/store.ts`), { placeAt, loadPlaces } = await import(`${here}/lib/places.ts`);
type Ev = { title: string; guid: string; day?: string; hora?: string };
let feed: Ev[] = [], osm: unknown[] = [], good = new Set(['/a']);
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title>${e.title}</title><link>https://example.org/${e.guid}</link><description></description><tipus>Infantils</tipus><datainici>${e.day ?? '20/01/2027'}</datainici><datafi></datafi><guid>${e.guid}</guid><hora>${e.hora ?? '11:00'}</hora><lloc>Plaça Barcelona</lloc><x>2,0823</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const server = http.createServer((q, r) => { const p = q.url!.split('?')[0]; if (p === '/robots.txt') return r.end(''); r.setHeader('content-type', p === '/osm' ? 'application/json' : 'text/xml'); if (p === '/osm') return r.end(JSON.stringify({ elements: osm })); if (!good.has(p)) { r.statusCode = 404; return r.end(); } r.end(rss(feed)); });
await new Promise<void>((ok) => server.listen(0, ok));
const at = `http://localhost:${(server.address() as { port: number }).port}`;
const use = (p: string) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': [{ id: 'f', type: 'rss', url: at + p, enabled: true }, { id: 'osm', type: 'overpass', url: `${at}/osm`, enabled: true, refresh_days: 1 }] } }));
const run = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now });
const draft = async (t: string) => (await G.listDrafts()).find((d: { item: { title: { ca: string } } }) => d.item.title.ca === t);
/** What the browser sends from the review page. */
const press = async (t: string, now: string, more: Record<string, string> = {}) => {
  const d = await draft(t), i = d.item, s = (v: unknown) => (v == null ? '' : String(v));
  const f: Record<string, string> = { action: 'publish', seen: G.seenOf(d), title: i.title.ca, summary: '', ageMin: s(i.ageMin), ageMax: s(i.ageMax), price: s(i.price), indoor: i.indoor ? 'yes' : 'no', start: s(i.start), end: s(i.end), knownPlace: placeAt(loadPlaces(), i)?.id ?? '', placeName: s(i.placeName), address: s(i.address), town: s(i.town), lat: s(i.lat), lng: s(i.lng), bookingUrl: s(i.bookingUrl), ...more };
  return G.reviewDraft(d.id, { get: (k: string) => f[k] ?? '', all: (k: string) => (k === 'themes' ? i.themes : []) }, now);
};
const say = async (label: string, t: string) => { const d = await draft(t), p = (await G.listItems()).find((i: { title: { ca: string } }) => i.title.ca === t);
  console.log(`  ${label}: ${p ? `PUBLIC ${p.start ?? p.lat} checked ${p.lastChecked}` : 'not public'} | ${d?.status} unread=${!!d?.unread} moved=${JSON.stringify(d?.sources.map((x: { moved?: unknown }) => x.moved ?? null))} ${JSON.stringify(d?.issues ?? [])} differs=${JSON.stringify(d ? G.differences(d).map((x: { theirs: { label: string }[] }) => x.theirs[0].label) : [])}`); };
const fresh = async (name: string) => { console.log(name); for (const k of await store().list('')) await store().del(k); good = new Set(['/a']); osm = []; use('/a'); };
const X = { title: 'Contes', guid: '1' }, other = { title: 'Altre', guid: 'o', day: '20/02/2027' };

await fresh('A. The feed had dropped it, the editor checked and published it. Then a GOOD new address, read every morning.');
feed = [X, other]; await run('2027-01-04T06:00'); feed = [other]; await run('2027-01-05T06:00'); await say('dropped', 'Contes');
console.log('  press', JSON.stringify(await press('Contes', '2027-01-05T09:00', { confirm: 'yes' }))); await run('2027-01-06T06:00'); await say('next morning', 'Contes');
good.add('/b'); use('/b'); for (const d of ['07', '08', '09', '10']) { const r = await run(`2027-01-${d}T06:00`); console.log('  feed', r.sources[0].status); await say(`Jan ${d}`, 'Contes'); }

await fresh('A2. The same without a change of address.');
feed = [X, other]; await run('2027-01-04T06:00'); feed = [other]; await run('2027-01-05T06:00'); await press('Contes', '2027-01-05T09:00', { confirm: 'yes' }); for (const d of ['07', '08', '09', '10']) await run(`2027-01-${d}T06:00`); await say('Jan 10', 'Contes');

await fresh('B. The editor corrected the day to a later one; the feed drops it after its own day. Then a GOOD new address.');
feed = [{ ...X, day: '06/01/2027' }, other]; await run('2027-01-04T06:00'); console.log('  press', JSON.stringify(await press('Contes', '2027-01-04T09:00', { start: '2027-01-20T11:00' }))); feed = [other]; await run('2027-01-07T06:00'); await say('feed dropped it', 'Contes');
good.add('/b'); use('/b'); for (const d of ['08', '09', '10', '11']) { await run(`2027-01-${d}T06:00`); await say(`Jan ${d}`, 'Contes'); }

await fresh('C. A wrong address, repaired with another wrong one each day; the event is cancelled on the first day.');
feed = [X, other]; await run('2027-01-04T06:00'); for (const d of ['05', '06', '07', '08', '09', '10']) { use(`/bad${d}`); await run(`2027-01-${d}T06:00`); } await say('Jan 10', 'Contes');

await fresh('C2. The old address is closed. The site has the new one (refuses the site); docs/LIVE_COMMIT was forgotten, so the morning script still asks the old one.');
feed = [X, other]; await run('2027-01-04T06:00'); good.clear(); for (const d of ['05', '06', '07', '08', '09', '10', '11', '12']) { use('/new'); await run(`2027-01-${d}T05:23`); use('/a'); await run(`2027-01-${d}T06:52`); } await say('Jan 12, 8 days without a reading', 'Contes');
await fresh('C3. One wrong address, left alone (the fixed case).');
feed = [X, other]; await run('2027-01-04T06:00'); use('/bad'); for (const d of ['05', '06', '07']) await run(`2027-01-${d}T06:00`); await say('Jan 07', 'Contes');

const museum = (lat: number) => ({ type: 'node', id: 7, lat, lon: 2.08, tags: { tourism: 'museum', name: 'Museu U' } }), M2 = { type: 'node', id: 8, lat: 41.48, lon: 2.09, tags: { tourism: 'museum', name: 'Museu Dos' } };
await fresh('D. A place published with the form goes off because it moved; the editor publishes it again BEFORE the second refresh.');
feed = [other]; osm = [museum(41.47), M2]; await run('2027-01-04T06:00'); console.log('  press', JSON.stringify(await press('Museu U', '2027-01-04T09:00')));
osm = [M2]; await run('2027-01-10T06:00'); await say('first refresh', 'Museu U'); console.log('  press', JSON.stringify(await press('Museu U', '2027-01-10T09:00', { confirm: 'yes' })));
osm = [museum(41.452), M2]; await run('2027-01-16T06:00'); await say('second refresh, map says 41.452', 'Museu U'); await run('2027-01-22T06:00'); await say('third', 'Museu U');

await fresh('E. The same, published after the second refresh: refused without a choice, then either choice.');
osm = [museum(41.47), M2]; await run('2027-01-04T06:00'); await press('Museu U', '2027-01-04T09:00', { address: 'Carrer Vell, 1', placeOk: 'yes' });
osm = [M2]; await run('2027-01-10T06:00'); osm = [museum(41.452), M2]; await run('2027-01-16T06:00'); await say('waiting', 'Museu U');
console.log('  nothing chosen', JSON.stringify(await press('Museu U', '2027-01-16T09:00'))); console.log('  source', JSON.stringify(await press('Museu U', '2027-01-16T09:00', { 'use-where': '0' }))); await say('after', 'Museu U'); console.log('  address', (await draft('Museu U')).item.address ?? '(none)');

await fresh('F. The editor gave a place another name for its place; the map did not change. Publish again.');
osm = [museum(41.47), M2]; await run('2027-01-04T06:00'); console.log('  press', JSON.stringify(await press('Museu U', '2027-01-04T09:00', { placeName: 'Casa Gran', placeOk: 'yes' }))); await run('2027-01-10T06:00'); await say('later', 'Museu U'); console.log('  only the price changed', JSON.stringify(await press('Museu U', '2027-01-10T09:00', { price: '3' })));
server.close(); rmSync(dir, { recursive: true, force: true });
