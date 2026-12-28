// The builder's own check (after round 12): the change from today's settings to the proposed ones, on a saved copy of the real agenda.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/builder-switch.mts <folder with kids.xml and town.xml>
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'switch-')), q = process.argv[2];
Object.assign(process.env, { KIDDU_STORE_DIR: `${dir}/store`, KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: `${dir}/s.json` });
const kids = readFileSync(`${q}/kids.xml`, 'utf8'); let town = readFileSync(`${q}/town.xml`, 'utf8');
const srv = http.createServer((r, a) => { a.setHeader('content-type', 'text/xml'); a.end(r.url === '/robots.txt' ? '' : r.url === '/kids' ? kids : town); });
await new Promise<void>((ok) => srv.listen(0, ok));
const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
const words = { types_with: ['Infantils'], titles_with: ['famili', 'infant', 'infantil', 'nens', 'canalla', 'titelles', 'contes', 'reis', 'patge', 'patgessa', 'fanalets', 'trenet', 'cinema de nadal', 'una hora de magia'], titles_without: ['va x tu', 'va per tu', 'joves', 'adults', 'sorteig', 'conferencia', 'xerrada'] };
const src = (x: Record<string, unknown>) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': [{ type: 'rss', enabled: true, ...x }] } }));
const { runPipeline } = await import('../../../pipeline/run');
const G = await import('../../../lib/gathering');
const run = async (n: number) => { const r = await runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now: `2026-12-${n}T05:23` }); if (r.sources[0].error) console.log(r.sources[0].error); };
const sum = async (label: string) => {
  const d = await G.listDrafts(), i = await G.listItems(), by: Record<string, number> = {}; for (const x of d) by[x.status] = (by[x.status] ?? 0) + 1;
  console.log(label, JSON.stringify({ drafts: d.length, by, public: i.length, fromAnEditor: i.filter((x) => x.origin === 'editor').length, questions: [...new Set(d.filter((x) => x.status === 'pending').flatMap((x) => x.issues))] })); return { d, i };
};
auto(true); src({ id: 'agenda', url: `${at}/town`, ...words }); await run(28); await sum('proposed settings on an empty store');
const { store } = await import('../../../lib/store'); for (const k of await store().list('')) await store().del(k);
auto(false); src({ id: 'a', url: `${at}/kids` }); await run(28); const before = (await sum('today\'s settings')).d;
let n = 0; for (const d of before) { n++; if (n % 5 === 0) await G.rejectDraft(d, 'no', '2026-12-28T09:00'); else if (n % 3 === 0 && d.item.lat != null) await G.publishDraft({ ...d, edited: true }, 'editor', '2026-12-28T09:00'); }
const decided = new Map((await sum('an editor decided on some')).d.filter((x) => x.status !== 'pending').map((x) => [x.id, x.status]));
auto(true); src({ id: 'agenda', url: `${at}/town`, ...words }); await run(29); const after = await sum('proposed settings, the next morning');
console.log('  events of before that are still known', before.filter((x) => after.d.some((y) => y.id === x.id)).length, 'of', before.length, '(the feed does not list what was over); decisions that changed', after.d.filter((x) => decided.has(x.id) && decided.get(x.id) !== x.status).length);
await run(30); await sum('a quiet morning');
const film = /(<title>\s*(?:<!\[CDATA\[)?)([^<]*"Neva")/; town = town.replace(film, '$1CANCEL·LAT $2'); await run(31);
console.log('one of the two screenings of "Neva" is cancelled; public:', JSON.stringify((await sum('')).i.filter((x) => Object.values(x.title)[0]!.includes('Neva')).map((x) => x.start)));
process.exit(0);
