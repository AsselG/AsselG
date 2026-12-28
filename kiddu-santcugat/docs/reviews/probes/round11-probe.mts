// Round 11 probes R1-R9: the edges of eb1c35e. A fake town hall; no request leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round11-probe.mts
import { mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'r11-'));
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
const shown = (d?: D) => d ? { status: d.status, issues: d.issues, differences: G.differences(d).map((x) => ({ [x.label]: { source: x.theirs.map((t) => t.label), draft: x.mine } })) } : 'no draft';
const say = (n: string, x: unknown) => console.log(`\n${n}\n  `, JSON.stringify(x));
const press = async (action: 'publish' | 'save', d: D, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => {
  const read = JSON.stringify(d); Object.assign(d.item, change); d.edited = true; d.updatedAt = now;
  if (action === 'save') { G.decide(d); return G.replaceDraft(d.id, d, read); }
  d.confirmed = d.cancelledBy?.length ? true : undefined; await G.publishDraft(d, 'editor', now, read); return true;
};
const SECOND = { title: 'CANCEL·LAT Contes', id: '2' };

// R1: an editor published; a second entry says cancelled; the first entry's text also changes, on the same day or a day later.
for (const how of ['second entry and a new text on the same day', 'second entry first, a new text the next day', 'only the second entry (control)']) {
  for (const on of [false, true]) {
    await reset(on); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes'));
    A.push(SECOND); if (how.includes('same day')) A[0].desc = 'Conta contes amb la Marta.';
    await run('2026-12-29'); const day1 = (await draft('Contes')).issues;
    if (how.includes('next day')) A[0].desc = 'Conta contes amb la Marta.';
    await run('2026-12-30'); const day2 = shown(await draft('Contes')); await press('publish', await draft('Contes'), {}, '2026-12-30T09:00'); await run('2026-12-31'); await run('2027-01-05');
    say(`R1 ${how}, auto_publish ${on}:`, { firstMorning: day1, secondMorning: day2, publicAfterPublish: await live() });
  }
}
// R2: the feed's address changes (or one of two feeds is deleted): the old page's last words stay in the draft.
for (const how of ['the only feed gets another address', 'one of two feeds is deleted']) {
  await reset(false); src(how.startsWith('one') ? [{ id: 'a' }, { id: 'b' }] : [{ id: 'a' }]); A = [{ title: 'Contes', id: '1' }, ...filler]; B = A.map((e) => ({ ...e }));
  await run('2026-12-28'); await press('publish', await draft('Contes')); src([{ id: 'b' }]); await run('2026-12-29'); const quiet = await live();
  B[0].hora = '17:00'; await run('2026-12-30'); const d = await draft('Contes'), moved = shown(d);
  const w = G.differences(d).find((x) => x.key === 'when'); const read = JSON.stringify(d); if (w) G.takeTheirs(d, 'when', w.theirs[0].says); d.edited = true; await G.publishDraft(d, 'editor', '2026-12-30T09:00', read);
  await run('2026-12-31'); const after = await live(); B[0].desc = 'Porteu coixins.'; await run('2027-01-01'); const e = await draft('Contes');
  say(`R2 ${how}; the feed says 17:00 and the editor took that; later only the text changes:`, { quiet, moved, after, thenTheEditorIsShown: shown(e), nowSays: G.nowSays(e), feedReallySays: '17:00' });
}
// R3: two feeds, only one has the change yet.
await reset(false); src([{ id: 'a' }, { id: 'b' }]); A = [{ title: 'Contes', id: '1' }, ...filler]; B = A.map((e) => ({ ...e })); await run('2026-12-28'); await press('publish', await draft('Contes')); A[0].hora = '17:00'; await run('2026-12-29');
say('R3 feed a says 17:00, feed b still 11:00:', { shown: shown(await draft('Contes')), public: await live() });
// R4: filter words: undecided and decided; other feed lists it or not.
for (const both of [false, true]) { await reset(true); src([...(both ? [{ id: 'a' }] : []), { id: 'b', titles_with: ['infantil'] }]); B = [{ title: 'Taller infantil', id: '7' }, ...filler]; A = B.map((e) => ({ ...e })); await run('2026-12-28'); const first = await live(); A[0].title = B[0].title = 'Taller de nadal'; A[0].hora = B[0].hora = '17:00'; await run('2026-12-29'); say(`R4 undecided, renamed out of the words and moved to 17:00, another feed lists it: ${both}:`, { first, then: await live(), draft: shown(await draft('Taller')) }); }
await reset(true); src([{ id: 'b', titles_with: ['infantil'] }]); B = [{ title: 'Taller infantil', id: '7' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Taller')); B[0].title = 'Taller de nadal'; await run('2026-12-29'); const r4 = shown(await draft('Taller')); await press('publish', await draft('Taller')); await run('2026-12-30'); const r4b = await live(); B[0].hora = '17:00'; await run('2026-12-31');
say('R4 decided, renamed, published again, moved:', { asked: r4, staysPublic: r4b, afterTheMove: await live(), draft: shown(await draft('Taller')) });
// R5: www or not.
const F = await import('../../../pipeline/feeds'); say('R5 numbers:', [F.eventNumber('www.santcugat.cat', '9'), F.eventNumber('santcugat.cat', '9')]);
// R6: second entry, undecided: public before, off after, the note stays for days; once per version; a rejected one is left alone.
await reset(true); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); const b6 = await live(); A.push({ ...SECOND }); await run('2026-12-29'); const o6 = await live(); A[0].desc = 'Nou text.'; await run('2026-12-30'); await run('2026-12-31'); const n6 = shown(await draft('Contes')); await press('publish', await draft('Contes'), {}, '2026-12-31T09:00'); await run('2027-01-01'); const s6 = await live(); A[A.length - 1].desc = 'Ho sentim'; await run('2027-01-02');
say('R6 second entry, nobody decided:', { b6, o6, n6, afterPublish: s6, afterANewVersionOfTheSecond: await live(), draft: shown(await draft('Contes')) });
// R7: a deleted source: past events forgotten, decisions kept.
await reset(false); src([{ id: 'a' }, { id: 'b' }]); A = [{ title: 'Contes', id: '1' }, { title: 'Circ', id: '3' }, ...filler]; B = [{ title: 'Altre z', id: 'z', day: '20/12/2027' }]; await run('2026-12-28'); await G.rejectDraft(await draft('Circ'), 'no', '2026-12-28T09:00'); src([{ id: 'b' }]); await run('2026-12-29'); await run('2027-01-10'); const p7 = [(await draft('Contes'))?.status, (await draft('Circ'))?.status]; await run('2027-08-01'); say('R7 deleted source, [undecided, rejected] on 10 January, then the rejected one on 1 August:', [p7, (await draft('Circ'))?.status ?? 'forgotten']);
// R8: without a time: last day shown; the editor's clock time stays.
await reset(false); A = [{ title: 'Pessebre', id: '7', day: '02/01/2027', to: '08/01/2027', hora: 'Matins' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Pessebre'), { start: '2027-01-02T10:00', end: '2027-01-08T13:00' }); A[0].to = '05/01/2027'; await run('2026-12-29'); { const d = await draft('Pessebre'), s = shown(d), mark = G.seenOf(d); G.takeTheirs(d, 'when', G.differences(d)[0].theirs[0].says); const took = [d.item.start, d.item.end]; A[0].to = '03/01/2027'; await run('2026-12-30'); say('R8 last day without a time:', { shown: s, took, openPageNotices: mark !== G.seenOf(await draft('Pessebre')) }); }
// R9: documents of families.
const kinds = ['party:x', 'partyans:x:1', 'partyq:x', 'partyimg:x', 'plan:x', 'group:x', 'profile:x', 'rsvp:x:1', 'secret:guest']; await reset(true); for (const k of kinds) await store().set(k, { keep: k });
A = [{ title: 'Contes', id: '1' }, SECOND, ...filler]; await run('2026-12-28'); src([]); await run('2027-01-03'); src([{ id: 'a' }]); await run('2027-12-01');
const mine = (await store().list('')).filter((k) => !/^(draft|run|page|catalogue):/.test(k)); say('R9 documents of families unchanged:', mine.length === 9 && (await Promise.all(mine.map(async (k) => JSON.stringify(await store().get(k)) === JSON.stringify({ keep: k })))).every(Boolean));
srv.close();
