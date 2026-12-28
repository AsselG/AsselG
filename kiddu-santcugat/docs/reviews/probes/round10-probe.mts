// Round 10 probes P1-P10: the edges of "any change after a decision asks again". A fake town hall; no request leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round10-probe.mts
import { mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'r10-'));
Object.assign(process.env, { KIDDU_STORE_DIR: path.join(dir, 'store'), KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: path.join(dir, 's.json') });
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
type Ev = { title: string; id?: string; day?: string; to?: string; hora?: string; lloc?: string; desc?: string; x?: string };
let A: Ev[] = [], B: Ev[] = [];
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id ?? ''}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const srv = http.createServer((q, r) => { const p = q.url!.split('?')[0]; if (p === '/robots.txt') return r.end(''); r.setHeader('content-type', 'text/xml'); r.end(rss(p === '/a' ? A : B)); });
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
const shown = (d?: D) => d ? { status: d.status, issues: d.issues, differences: (G.differences?.(d) ?? []).map((x) => ({ [x.label]: { source: x.theirs.map((t) => t.label), draft: x.mine } })), sourceText: d.sources.map((s) => s.excerpt.replace(/\n+/g, ' / ')) } : 'no draft';
const say = (n: string, x: unknown) => console.log(`\n${n}\n  `, JSON.stringify(x));
/** What app/api/admin/draft/route.ts does after its checks; `mine` for every difference. */
const press = async (action: 'publish' | 'save', d: D, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => {
  const read = JSON.stringify(d); Object.assign(d.item, change); d.edited = true; d.updatedAt = now;
  if (action === 'save') { G.decide(d); return G.replaceDraft(d.id, d, read); }
  d.confirmed = d.cancelledBy?.length ? true : undefined; await G.publishDraft(d, 'editor', now, read); return true;
};

// P1: several days, no time in the feed; only the last day changes.
await reset(false); A = [{ title: 'Pessebre', id: '7', day: '02/01/2027', to: '08/01/2027', hora: '' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Pessebre'));
A[0].to = '05/01/2027'; await run('2026-12-29'); const p1 = [await live(), shown(await draft('Pessebre'))]; await press('publish', await draft('Pessebre'), {}, '2026-12-29T09:00'); await run('2026-12-30'); await run('2027-01-07');
say('P1 no time in the feed; it ends on the 5th instead of the 8th. What the editor is shown, then Publish; public on the 7th:', { afterTheChange: p1, publicOnThe7th: await live() });
// P1b: the same with a time.
await reset(false); A = [{ title: 'Pessebre', id: '7', day: '02/01/2027', to: '08/01/2027' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Pessebre')); A[0].to = '05/01/2027'; await run('2026-12-29');
say('P1b the same event with a time in the feed:', shown(await draft('Pessebre')));

// P2: a feed with titles_with. A rename drops the event out of the filter; the editor republishes it; then the feed moves it.
for (const how of ['renamed, one filtered feed', 'left the children feed, still in the filtered whole agenda']) {
  await reset(true); const w = { titles_with: ['infantil'] };
  if (how.startsWith('renamed')) { src([{ id: 'b', ...w }]); B = [{ title: 'Taller infantil', id: '7' }, ...filler]; } else { src([{ id: 'a' }, { id: 'b', ...w }]); A = [{ title: 'Taller', id: '7' }, ...filler]; B = [...A.map((e) => ({ ...e }))]; }
  await run('2026-12-28'); await press('publish', await draft('Taller'));
  if (how.startsWith('renamed')) B[0].title = 'Taller de nadal'; else A.shift();
  await run('2026-12-29'); const d = await draft('Taller'), first = { public: await live(), status: d.status, issues: d.issues, factsNow: d.sources.map((s) => s.facts), waiting: (await G.listDrafts('pending')).length };
  await press('publish', d, {}, '2026-12-29T09:00'); await run('2026-12-30'); const stays = await live();
  Object.assign(B[0], { hora: '17:00', day: '04/01/2027', lloc: 'Teatre Nou' }); await run('2026-12-31'); await run('2027-01-04');
  const moved = await live(); B[0].title = `CANCEL·LAT ${B[0].title}`; await run('2027-01-04');
  say(`P2 ${how}; the editor confirms and publishes; then the feed says 4 January 17:00, Teatre Nou:`, { afterFirstChange: first, stays, publicAfterTheMove: moved, publicAfterCancelled: await live() });
}

// P3: only the point on the map moved.
await reset(false); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); A[0].x = '2,0400'; await run('2026-12-29'); say('P3 the point moved 3.5 km, same name:', shown(await draft('Contes')));
// P4: only the text changed.
A[0] = { title: 'Contes', id: '7' }; await run('2026-12-29'); await press('publish', await draft('Contes')); A[0].desc = 'Conta contes. Nou horari: 17 h'; await run('2026-12-30'); say('P4 only the text changed, "Nou horari: 17 h":', shown(await draft('Contes')));
// P5: moved, the editor keeps 11:00 and presses Save; next morning.
await reset(false); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); A[0].hora = '17:00'; await run('2026-12-29'); await press('save', await draft('Contes')); await run('2026-12-30');
say('P5 moved to 17:00, the editor saves the draft, the feed still says 17:00. The note next morning:', shown(await draft('Contes')));
// P6: a page left open while only the last day changes for the second time.
await reset(false); A = [{ title: 'Expo', id: '7', day: '02/01/2027', to: '08/01/2027' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Expo')); A[0].to = '09/01/2027'; await run('2026-12-29');
const open = await draft('Expo'), mark = G.seenOf(open); A[0].to = '03/01/2027'; await run('2026-12-30'); say('P6 the page was open since the last day became the 9th; now it is the 3rd. Does the server see that the page is old?', { opened: shown(open), now: shown(await draft('Expo')), pageCountsAsCurrent: mark === G.seenOf(await draft('Expo')) });
// P7: a source deleted from the file; its waiting events after their day.
for (const off of ['switched off', 'deleted']) { await reset(false); src([{ id: 'a' }, { id: 'b' }]); A = [{ title: 'Contes', id: '7' }, ...filler]; B = [{ title: 'Altre infantil z', id: 'z', day: '20/12/2027' }]; await run('2026-12-28'); src([...(off === 'deleted' ? [] : [{ id: 'a', enabled: false }]), { id: 'b' }]); await run('2026-12-29'); await run('2027-06-01'); say(`P7 a source ${off}; its event of 5 January on 1 June:`, (await draft('Contes'))?.status ?? 'forgotten'); }
// P8: the town hall cancels with a new entry and leaves the old one listed.
await reset(true); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); A.push({ title: 'CANCEL·LAT Contes', id: '2' }); await run('2026-12-29'); say('P8 a new entry "CANCEL·LAT Contes", same day, time and place; the old entry is still listed:', { public: await live(), draft: shown(await draft('Contes')) });
// P10: confirmed although cancelled; then the cancelled entry itself changes.
for (const change of [{ day: '12/01/2027' }, { desc: 'Ajornat al 12 de gener' }]) { await reset(false); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); A[0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); await press('publish', await draft('Contes')); await run('2026-12-30'); const before = (await live()).length; Object.assign(A[0], change); await run('2026-12-31'); say(`P10 confirmed although cancelled, then ${JSON.stringify(change)}:`, { before, after: await live() }); }
await reset(true); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28');
// P9: what belongs to families.
for (const k of ['party:x', 'partyans:x:1', 'partyq:x', 'partyimg:x', 'plan:x', 'group:x', 'profile:x', 'rsvp:x:1', 'secret:guest']) await store().set(k, { keep: k });
await press('publish', await draft('Contes')); A = filler; await run('2027-01-02'); src([]); await run('2027-01-03'); src([{ id: 'a' }]); await run('2027-12-01');
const mine = (await store().list('')).filter((k) => !/^(draft|run|page|catalogue):/.test(k)); say('P9 documents of families unchanged:', mine.length === 9 && (await Promise.all(mine.map(async (k) => JSON.stringify(await store().get(k)) === JSON.stringify({ keep: k })))).every(Boolean));
srv.close();
