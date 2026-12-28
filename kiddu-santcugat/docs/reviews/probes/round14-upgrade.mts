// Round 14 probe W1: drafts written by ff30a70 on the real agenda, read by deaa67f. Nothing leaves this machine.
// Run the first line in a copy of ff30a70 and the second in deaa67f, with the same empty store folder (after npm run config):
//   npx tsx --conditions=react-server docs/reviews/probes/round14-upgrade.mts <folder with kids.xml and town.xml> <store> before today|proposed
//   npx tsx --conditions=react-server docs/reviews/probes/round14-upgrade.mts <same> <store> after today|proposed
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
const [q, dir, stage, then] = process.argv.slice(2), tmp = mkdtempSync(path.join(tmpdir(), 'up-'));
Object.assign(process.env, { KIDDU_STORE_DIR: dir, KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: `${tmp}/s.json` });
const file = (n: string) => readFileSync(`${q}/${n}.xml`, 'utf8');
const srv = http.createServer((r, a) => { a.setHeader('content-type', 'text/xml'); a.end(r.url === '/robots.txt' ? '' : file(r.url!.slice(1))); });
const port = stage === 'before' ? 0 : Number(readFileSync(`${dir}.port`, 'utf8')); await new Promise<void>((ok) => srv.listen(port, ok)); const p = (srv.address() as AddressInfo).port; writeFileSync(`${dir}.port`, `${p}`);
const at = `http://localhost:${p}`, block = readFileSync('docs/proposals/22_daily_real_events.md', 'utf8').split('```yaml').find((x) => x.includes('ajuntament-agenda-rss'))!.split('```')[0];
const use = (which: string) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: which === 'proposed' }, pipeline: { request_delay_ms: 0 } }); writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': [which === 'proposed' ? { ...(YAML.parse(block) as object[])[0], url: `${at}/town` } : { id: 'ajuntament-infantils-rss', type: 'rss', enabled: true, url: `${at}/kids` }] } })); };
const { runPipeline } = await import('../../../pipeline/run'); const G = await import('../../../lib/gathering');
const night = async (d: string) => { for (const t of ['rss', 'overpass']) await runPipeline({ area: 'sant-cugat', ai: false, tidy: true, types: [t], now: `${d}T04:23` }); };
const sum = async (l: string) => { const d = await G.listDrafts(), by: Record<string, number> = {}; for (const x of d) by[`${x.status}${x.edited ? ' (editor)' : ''}`] = (by[`${x.status}${x.edited ? ' (editor)' : ''}`] ?? 0) + 1; console.log(`W1 ${l}:`, JSON.stringify({ by, public: (await G.listItems()).length, questions: [...new Set(d.filter((x) => x.status !== 'published').flatMap((x) => x.issues))] })); };
if (stage === 'before') { use('today'); await night('2026-12-29'); let n = 0; for (const d of await G.listDrafts()) { n++; const was = JSON.stringify(d); d.edited = true; if (n % 4 === 0) await G.rejectDraft(d, 'no', '2026-12-29T09:00'); else if (n % 3 === 0 && d.item.lat != null) await G.publishDraft(d, 'editor', '2026-12-29T09:00', was); } await sum('written by the old version, an editor decided on some'); }
else { use(then); for (const d of ['2026-12-30', '2026-12-31']) { await night(d); await sum(`the new version, ${then}, ${d}`); } }
process.exit(0);
