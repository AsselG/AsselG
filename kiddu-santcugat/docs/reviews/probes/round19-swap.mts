// Round 19: deploy and going back, for events and places. The same mornings on one store, read by either version: all old, all new, old then new, new then old.
// Each morning is a process of its own in the folder of that version. Local only, made-up feed and map.
//   npx tsx docs/reviews/probes/round19-swap.mts <old app folder> <new app folder>      (npm ci and npm run config done in both)
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
const [OLD, NEW] = process.argv.slice(2).map((x) => path.resolve(x)), dir = mkdtempSync(path.join(tmpdir(), 'round19-swap-'));
type Ev = { t: string; id: string; h?: string };
let feed: Ev[] = [], osm: unknown[] = [], up = true;
const server = http.createServer((q, r) => { const p = q.url!.split('?')[0]; if (p === '/robots.txt') return r.end(''); r.setHeader('content-type', p === '/osm' ? 'application/json' : 'text/xml'); if (p === '/osm') return r.end(JSON.stringify({ elements: osm })); if (!up) { r.statusCode = 503; return r.end(); }
  r.end(`<rss><channel>${feed.map((e) => `<item><title>${e.t}</title><link>https://example.org/${e.id}</link><description></description><tipus>Infantils</tipus><datainici>20/01/2027</datainici><datafi></datafi><guid>${e.id}</guid><hora>${e.h ?? '11:00'}</hora><lloc>Plaça Barcelona</lloc><x>2,0823</x><y>41,469</y></item>`).join('')}</channel></rss>`); });
await new Promise<void>((ok) => server.listen(0, ok));
const at = `http://localhost:${(server.address() as { port: number }).port}`;
const use = (p: string) => writeFileSync(`${dir}/s.json`, JSON.stringify({ areas: { 'sant-cugat': [{ id: 'f', type: 'rss', url: at + p, enabled: true }, { id: 'osm', type: 'overpass', url: `${at}/osm`, enabled: true, refresh_days: 1 }] } }));
const STEP = `(async () => { const h = process.cwd(), { runPipeline } = await import(h + '/pipeline/run.ts'), G = await import(h + '/lib/gathering.ts'), P = await import(h + '/lib/places.ts'), now = process.env.AT;
if (process.env.PRESS) { for (const d of await G.listDrafts()) if (process.env.PRESS.split(',').includes(d.item.title.ca)) { const i = d.item, s = (v) => v == null ? '' : String(v), f = { action: 'publish', confirm: 'yes', seen: G.seenOf(d), title: i.title.ca, ageMin: s(i.ageMin), ageMax: s(i.ageMax), price: s(i.price), indoor: i.indoor ? 'yes' : 'no', start: s(i.start), end: s(i.end), knownPlace: (P.placeAt(P.loadPlaces(), i) || {}).id || '', placeName: s(i.placeName), address: s(i.address), town: s(i.town), lat: s(i.lat), lng: s(i.lng), bookingUrl: s(i.bookingUrl) }; const o = await G.reviewDraft(d.id, { get: (k) => f[k] || '', all: (k) => k === 'themes' ? i.themes : [] }, now); if (o.kind !== 'published') console.log('PRESS ' + i.title.ca + ' ' + JSON.stringify(o)); } }
else await runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now });
const ds = await G.listDrafts(); ds.forEach((d) => { G.seenOf(d); G.differences(d); G.nowSays(d); });
console.log((await G.listItems()).map((i) => i.title.ca + '@' + (i.start ? i.start.slice(5) : i.lat)).sort().join(' ') + ' | ' + ds.filter((d) => d.status !== 'published').map((d) => d.item.title.ca + ':' + d.status + (d.unread ? ':unread' : '')).sort().join(' ')); })();`;
writeFileSync(`${dir}/step.cts`, STEP);
const step = (cwd: string, store: string, AT: string, PRESS = '') => new Promise<string>((ok) => execFile(path.join(cwd, 'node_modules/.bin/tsx'), ['--conditions=react-server', `${dir}/step.cts`], { cwd, env: { ...process.env, KIDDU_BLOBS_SITE_ID: '', KIDDU_BLOBS_TOKEN: '', KIDDU_STORE_DIR: store, KIDDU_TEST_HOOKS: '1', KIDDU_PLACES_PATH: 'tests/fixtures/places.json', KIDDU_SOURCES_PATH: `${dir}/s.json`, AT, PRESS, KIDDU_SITE_OVERRIDES: JSON.stringify({ publishing: { auto_publish: true }, pipeline: { request_delay_ms: 0 } }) } as NodeJS.ProcessEnv }, (_e, o, err) => ok((o.trim() || err.slice(0, 400)).replace(/\n/g, ' ; '))));
const m = (id: number, name: string, lat: number) => ({ type: 'node', id, lat, lon: 2.08, tags: { tourism: 'museum', name } });
const ev = (...x: [string, string?][]) => x.map(([t, h]) => ({ t, id: t.replace('CANCEL·LAT ', ''), h }));
// day, what happens before that morning, or which drafts the editor publishes
const STORY: [string, () => void, string?][] = [
  ['04', () => { use('/a'); up = true; feed = ev(['Contes'], ['Circ'], ['Titelles'], ['Dansa']); osm = [m(1, 'Museu U', 41.47), m(2, 'Museu Dos', 41.48), m(3, 'Museu Tres', 41.46)]; }],
  ['04', () => {}, 'Contes,Circ,Museu U,Museu Dos'],
  ['05', () => { feed = ev(['Contes'], ['CANCEL·LAT Circ'], ['Titelles', '17:00'], ['Dansa']); }],
  ['06', () => { osm = [m(2, 'Museu Dos', 41.48), m(3, 'Museu Tres', 41.46)]; }],
  // <- here the version changes
  ['07', () => { osm = [m(1, 'Museu U', 41.452), m(2, 'Museu Dos', 41.48), m(3, 'Museu Tres', 41.46)]; feed = ev(['Contes'], ['Circ'], ['Titelles', '17:00'], ['Dansa']); }],
  ['08', () => { use('/b'); up = false; }], ['09', () => {}], ['10', () => {}],
  // <- and here, in the second pair
  ['11', () => { up = true; feed = ev(['Contes'], ['Titelles', '17:00'], ['Dansa']); }], ['12', () => {}], ['12', () => {}, 'Contes,Museu U'], ['13', () => {}],
];
const PLANS: [string, (n: number) => string][] = [['all old', () => OLD], ['all new', () => NEW], ['old, new from step 5', (n) => (n < 4 ? OLD : NEW)], ['new, old from step 5', (n) => (n < 4 ? NEW : OLD)], ['old, new from step 9', (n) => (n < 8 ? OLD : NEW)], ['new, old from step 9', (n) => (n < 8 ? NEW : OLD)]];
for (const [n, [d, change, press]] of STORY.entries()) { change(); const out = await Promise.all(PLANS.map(([name, who]) => step(who(n), `${dir}/${name.replace(/\W/g, '')}`, `2027-01-${d}T${press ? '18:00' : '06:52'}`, press)));
  const groups = new Map<string, string[]>(); out.forEach((o, i) => groups.set(o, [...(groups.get(o) ?? []), PLANS[i][0]])); console.log(`step ${n + 1}, Jan ${d}${press ? ' editor' : ''}`); for (const [o, names] of groups) console.log(`   ${groups.size > 1 ? `[${names.join(' / ')}] ` : ''}${o}`); }
server.close(); rmSync(dir, { recursive: true, force: true });
