// Round 13 probe U1-U3 at ff30a70: a saved copy of the real agenda over drafts in the November shape. Nothing leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round13-real.mts <folder with kids.xml and town.xml>
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
const dir = mkdtempSync(path.join(tmpdir(), 'real-')), q = process.argv[2];
Object.assign(process.env, { KIDDU_STORE_DIR: `${dir}/store`, KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: `${dir}/s.json` });
const kids = readFileSync(`${q}/kids.xml`, 'utf8'); let town = readFileSync(`${q}/town.xml`, 'utf8');
const srv = http.createServer((r, a) => { a.setHeader('content-type', 'text/xml'); a.end(r.url === '/robots.txt' ? '' : r.url === '/kids' ? kids : town); });
await new Promise<void>((ok) => srv.listen(0, ok)); const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
// The proposed block, read from the proposal itself.
const md = readFileSync('docs/proposals/22_daily_real_events.md', 'utf8'), block = md.split('```yaml').find((x) => x.includes('ajuntament-agenda-rss'))!.split('```')[0];
const proposed = (YAML.parse(block) as Record<string, unknown>[])[0];
const src = (x: Record<string, unknown>) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': [x] } }));
const today = () => src({ id: 'ajuntament-infantils-rss', type: 'rss', enabled: true, url: `${at}/kids` }), next = () => src({ ...proposed, url: `${at}/town` });
const { runPipeline } = await import('../../../pipeline/run'); const G = await import('../../../lib/gathering'); const { store } = await import('../../../lib/store'); const { parseRss } = await import('../../../pipeline/feeds'); const { norm } = await import('../../../lib/places');
const run = (d: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now: `${d}T05:23` });
const sum = async () => { const d = await G.listDrafts(), by: Record<string, number> = {}; for (const x of d) by[x.status] = (by[x.status] ?? 0) + 1; return { by, public: (await G.listItems()).length, questions: [...new Set(d.flatMap((x) => x.issues))] }; };
const all = parseRss(town), wrong = async () => (await G.listItems()).filter((i) => !all.some((f) => { const [d, m, y] = f.datainici.split('/'); return f.title.trim() === i.title.ca!.trim() && i.start!.startsWith(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`) && (f.lloc || undefined) === i.placeName; })).length;
// U1: November drafts, then today's config, then the proposed one; and straight to the proposed one.
for (const straight of [false, true]) {
  for (const k of await store().list('')) await store().del(k);
  auto(false); today(); await run('2026-12-27');
  for (const d of await G.listDrafts()) { const { feedIds: _, decided: _d, read: _r, ...old } = d; await G.saveDraft({ ...old, sources: d.sources.map(({ sourceId, url, excerpt, fetchedAt }) => ({ sourceId, url, excerpt, fetchedAt })) }); }
  const out: unknown[] = []; if (!straight) { await run('2026-12-28'); out.push(await sum()); }
  auto(true); next(); await run('2026-12-29'); out.push(await sum()); const list = JSON.stringify((await G.listItems()).map((i) => [i.id, i.start]).sort()); await run('2026-12-30'); out.push(await sum());
  console.log(`U1 November drafts, ${straight ? 'straight to the proposed settings' : "today's config, then the proposed settings"}:`, JSON.stringify(out), 'public events that do not match the feed:', await wrong(), 'second morning lost:', JSON.parse(list).length - (await G.listItems()).length);
}
// U2: how many public events share their day with a title that contains theirs (or is contained)?
const t = (s: string) => ` ${norm(s)} `, pub = await G.listItems(); const pairs = pub.flatMap((i) => all.filter((f) => { const [d, m, y] = f.datainici.split('/'); return i.start!.startsWith(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`) && t(f.title) !== t(i.title.ca!) && (t(f.title).includes(t(i.title.ca!)) || t(i.title.ca!).includes(t(f.title))); }).map((f) => `${i.title.ca} <> ${f.title}`));
console.log('U2 public events with another title of the same day inside theirs, or the other way round:', pairs.length, JSON.stringify(pairs.slice(0, 6)));
// U3: each public event cancelled on its own by a second entry "X. Cancel·lat per pluja".
const some = pub.filter((_, n) => n % 4 === 0); town = town.replace('</channel>', some.map((i, n) => { const [y, m, d] = i.start!.slice(0, 10).split('-'); return `<item><title><![CDATA[${i.title.ca}. Cancel·lat per pluja]]></title><guid>zz${n}</guid><datainici>${d}/${m}/${y}</datainici><datafi></datafi><hora></hora><lloc></lloc><x></x><y></y><tipus>Altres</tipus><link></link><description></description></item>`; }).join('') + '</channel>');
await run('2026-12-31'); const left = new Set((await G.listItems()).map((i) => i.id)); console.log('U3 second entries added:', some.length, '; first ones still public:', some.filter((i) => left.has(i.id)).length, '; others taken off with them:', pub.filter((i) => !some.includes(i) && !left.has(i.id) && i.start! > '2026-12-31').map((i) => i.title.ca));
process.exit(0);
