// Round 12 probes S1-S9: two feeds that part ways, at 6607787. A fake town hall; no request leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round12-probe.mts
import { mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'rnd-'));
Object.assign(process.env, { KIDDU_STORE_DIR: path.join(dir, 'store'), KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: path.join(dir, 's.json') });
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
type Ev = { title: string; id?: string; day?: string; to?: string; hora?: string; lloc?: string; desc?: string; x?: string };
let A: Ev[] = [], B: Ev[] = [];
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id ?? ''}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const down = new Set<string>(); const srv = http.createServer((q, r) => { const p = q.url!.split('?')[0]; if (down.has(p)) { r.statusCode = 503; return r.end(); } if (p === '/robots.txt') return r.end(''); r.setHeader('content-type', 'text/xml'); r.end(rss(p === '/a' ? A : B)); });
await new Promise<void>((ok) => srv.listen(0, ok));
const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const src = (list: Record<string, unknown>[]) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': list.map((x) => ({ type: 'rss', url: `${at}/${x.id}`, enabled: true, ...x })) } }));
const { runPipeline } = await import('../../../pipeline/run');
const G = await import('../../../lib/gathering');
const { store } = await import('../../../lib/store');
type D = Awaited<ReturnType<typeof G.listDrafts>>[number];
const filler: Ev[] = [1, 2, 3].map((n) => ({ title: `Altre infantil ${n}`, id: `f${n}`, day: '20/02/2027' }));
const reset = async (on: boolean) => { for (const k of await store().list('')) await store().del(k); A = []; B = []; auto(on); src([{ id: 'a' }]); };
const run = (day: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now: `${day}T05:23` });
const live = async () => (await G.listItems()).filter((i) => !i.title.ca!.startsWith('Altre')).map((i) => `${i.title.ca} @${i.start}${i.end ? ` to ${i.end}` : ''}, ${i.placeName} (${i.origin})`);
const draft = async (t: string) => (await G.listDrafts()).find((d) => d.item.title.ca!.includes(t))!;
const shown = (d?: D) => d ? { status: d.status, issues: d.issues, differences: G.differences(d).map((x) => ({ [x.label]: { source: x.theirs.map((t) => t.label), draft: x.mine } })) } : 'no draft';
const say = (n: string, x: unknown) => console.log(`\n${n}\n  `, JSON.stringify(x));
const press = async (action: 'publish' | 'save', d: D, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => {
  const read = JSON.stringify(d); Object.assign(d.item, change); d.edited = true; d.updatedAt = now;
  if (action === 'save') { G.decide(d); return G.replaceDraft(d.id, d, read); }
  d.confirmed = d.cancelledBy?.length ? true : undefined; await G.publishDraft(d, 'editor', now, read); return true;
};
const two = [{ id: 'a' }, { id: 'b' }], start = async (on: boolean, a: Partial<Ev> = {}, b: Partial<Ev> = {}) => { await reset(on); down.clear(); src(two); A = [{ title: 'Contes', id: '1', ...a }, ...filler]; B = [{ title: 'Contes', id: '1', ...b }, ...filler.map((x) => ({ ...x }))]; await run('2026-12-28'); };
const drop = (l: Ev[]) => l.splice(l.findIndex((x) => x.id === '1'), 1);
const see = async () => ({ public: await live(), draft: shown(await draft('Contes')) });

// S1 feed a announces 17:00 while b is down (shown, as intended). Next day a is down and b, back, still says the old time.
await start(true); down.add('/b'); A[0].hora = '17:00'; await run('2026-12-29'); const s1a = await live(); down.clear(); down.add('/a'); await run('2026-12-30'); const s1b = await see(); down.clear(); await run('2026-12-31'); say('S1 a moves it (b down); next day a down, b still the old time; then both up:', { s1a, s1b, s1c: await see() });
// S1b the same move seen by both the next day (control)
await start(true); down.add('/b'); A[0].hora = '17:00'; await run('2026-12-29'); down.clear(); await run('2026-12-30'); say('S1b control, both up the next day:', await see());
// S2 a: usual, b: cancelled; the editor checked with the organiser and publishes; then a, the only page that listed it, drops it.
for (const on of [false, true]) { await start(on); B[0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); await press('publish', await draft('Contes'), {}, '2026-12-29T09:00'); const before = await see(); drop(A); await run('2026-12-30'); await run('2027-01-05'); say(`S2 confirmed against b, then a drops it (auto ${on}):`, { before, after: await see(), cancelledBy: (await draft('Contes')).cancelledBy }); }
// S2b mirrored: the page that said cancelled drops it (control)
await start(false); B[0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); await press('publish', await draft('Contes'), {}, '2026-12-29T09:00'); drop(B); await run('2026-12-30'); say('S2b control, b drops it:', await see());
// S2c the owner deletes feed a
await start(false); B[0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); await press('publish', await draft('Contes'), {}, '2026-12-29T09:00'); src([{ id: 'b' }]); await run('2026-12-30'); say('S2c confirmed, then feed a is deleted:', await see());
// S3 a 17:00, b 11:00, the editor chose a's; a drops it; b, the only page left, says 11:00.
await start(false, { hora: '17:00' }); await press('publish', await draft('Contes'), { start: '2027-01-05T17:00' }); const s3 = await see(); drop(A); await run('2026-12-29'); await run('2027-01-04'); say('S3 editor chose a (17:00) over b (11:00); a drops it:', { s3, after: await see() });
// S4 a's text announces a cancellation, then a drops the event; b lists it as usual. Nobody decided.
await start(true); A[0].desc = "Avís: l'activitat se suspèn per pluja"; await run('2026-12-29'); const s4 = await see(); drop(A); await run('2026-12-30'); await run('2026-12-31'); say('S4 notice in a, then a drops it:', { s4, after: await see() });
// S4b the same with "cancelled" in a's title (control)
await start(true); A[0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); drop(A); await run('2026-12-30'); await run('2026-12-31'); say('S4b control, cancelled in the title:', await see());
// S5 feeds disagree, then a drops it
await start(true); A[0].hora = '17:00'; await run('2026-12-29'); const s5 = await see(); drop(A); await run('2026-12-30'); await run('2026-12-31'); say('S5 a 17:00, b 11:00, asked; a drops it:', { s5, after: await see() });
// S6 the editor took 17:00; the feed gets another address and says 11:00 again
await reset(false); src([{ id: 'a' }]); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); A[0].hora = '17:00'; await run('2026-12-29'); await press('publish', await draft('Contes'), { start: '2027-01-05T17:00' }, '2026-12-29T09:00'); const s6 = await live(); src([{ id: 'b' }]); B = A.map((x) => ({ ...x })); B[0].hora = '11:00'; await run('2026-12-30'); await run('2026-12-31'); say('S6 new address, back to 11:00:', { s6, after: await see() });
// S7 second entry that leaves out the time, or adds a word; one feed
for (const s of [{ hora: '' }, { title: 'CANCEL·LAT per pluja: Contes' }, { lloc: '' }]) { await reset(true); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); A.push({ title: 'CANCEL·LAT Contes', id: '2', ...s }); await run('2026-12-29'); say(`S7 second entry ${JSON.stringify(s)}:`, await see()); }
// S8 answered second entry; later the first changes: is the second named again?
await reset(false); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); A.push({ title: 'CANCEL·LAT Contes', id: '2' }); await run('2026-12-29'); await press('publish', await draft('Contes'), {}, '2026-12-29T09:00'); A[0].desc = 'Porteu coixins.'; await run('2026-12-30'); say('S8 second entry answered, then the first changes its text:', await see());
// S9 documents of families through all of it
const kinds = ['party:x', 'partyans:x:1', 'partyq:x', 'partyimg:x', 'plan:x', 'group:x', 'profile:x', 'rsvp:x:1', 'secret:guest']; await reset(true); for (const k of kinds) await store().set(k, { keep: k });
src(two); A = [{ title: 'Contes', id: '1' }, { title: 'CANCEL·LAT Contes', id: '2' }, ...filler]; B = [{ title: 'Contes', id: '1', hora: '17:00' }, ...filler]; await run('2026-12-28'); src([]); await run('2027-01-03'); src(two); await run('2027-12-01');
const kept = (await store().list('')).filter((k) => !/^(draft|run|page|catalogue):/.test(k)); say('S9 documents of families unchanged:', kept.length === 9 && (await Promise.all(kept.map(async (k) => JSON.stringify(await store().get(k)) === JSON.stringify({ keep: k })))).every(Boolean));
// S10 a feed is switched off for a day and on again; nothing changed. One nobody decided on, one an editor published.
await reset(true); A = [{ title: 'Contes', id: '1' }, { title: 'Circ', id: '3' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Circ')); src([{ id: 'a', enabled: false }]); await run('2026-12-29'); const s10 = await live(); src([{ id: 'a' }]); const on10: unknown[] = []; for (const d of ['2026-12-30', '2026-12-31', '2027-01-01']) { await run(d); on10.push(await live()); } say('S10 feed off on the 29th, on again; public on the 30th, 31st, 1st:', { off: s10, on10, circ: shown(await draft('Circ')) });
// S11 ways to write the second entry
const s11: Record<string, number> = {}; for (const title of ['CANCEL·LAT Contes', 'CANCEL·LAT! Contes', 'Contes (CANCEL·LAT)', 'Contes - ajornat', 'Contes. Cancel·lat per pluja', 'ACTE CANCEL·LAT: Contes']) { await reset(true); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); A.push({ title, id: '2' }); await run('2026-12-29'); s11[title] = (await live()).length; } say('S11 second entry written as (1 = first entry still public):', s11);
srv.close();
