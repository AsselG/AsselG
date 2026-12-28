// Round 8 probes P1-P10: what happens to an event after it was published. A fake town hall; no request leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round8-probe.mts
import { mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'r8-'));
Object.assign(process.env, { KIDDU_STORE_DIR: path.join(dir, 'store'), KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: path.join(dir, 's.json') });
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
type Ev = { title: string; id?: string; day?: string; to?: string; hora?: string; lloc?: string; desc?: string };
let A: Ev[] = [], B: Ev[] = [], slow = 0;
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id ?? ''}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>2,0823</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const srv = http.createServer(async (q, r) => {
  const p = q.url!.split('?')[0];
  if (p === '/robots.txt') return r.end('');
  if (slow) await new Promise((ok) => setTimeout(ok, Math.random() * slow));
  r.setHeader('content-type', 'text/xml'); r.end(rss(p === '/a' ? A : B));
});
await new Promise<void>((ok) => srv.listen(0, ok));
const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const src = (list: Record<string, unknown>[]) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': list.map((x) => ({ type: 'rss', url: `${at}/${x.id}`, enabled: true, ...x })) } }));
const { runPipeline } = await import('../../../pipeline/run');
const G = await import('../../../lib/gathering');
const { store } = await import('../../../lib/store');
const { isCancelled } = await import('../../../pipeline/feeds');
const filler: Ev[] = [1, 2, 3].map((n) => ({ title: `Altre ${n}`, id: `f${n}`, day: '20/01/2027' }));
const reset = async (on = true) => { for (const k of await store().list('')) await store().del(k); A = []; B = []; slow = 0; auto(on); src([{ id: 'a' }]); };
const run = (day: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now: `${day}T05:23` });
const live = async () => (await G.listItems()).filter((i) => !i.title.ca!.startsWith('Altre')).map((i) => `${i.title.ca} @${i.start} (${i.origin})`).sort();
const draft = async (t: string) => (await G.listDrafts()).find((d) => d.item.title.ca!.includes(t))!;
const state = (d?: { status: string; edited?: boolean; held?: boolean; issues: string[]; item: { start?: string } } | null) => d ? { status: d.status, edited: d.edited, held: d.held, start: d.item.start, issues: d.issues } : 'no draft';
const say = (n: string, x: unknown) => console.log(`\n${n}\n  `, typeof x === 'string' ? x : JSON.stringify(x));
/** What app/api/admin/draft/route.ts does with an unchanged or corrected form. */
const editorPublishes = async (t: string, start?: string, now = '2026-12-28T09:00') => { const d = await draft(t); await G.publishDraft({ ...d, edited: true, item: { ...d.item, start: start ?? d.item.start } }, 'editor', now); };

for (const on of [false, true]) { // P1
  await reset(on);
  A = [{ title: 'Contes', id: '7', desc: 'Avís (28/12/2026): canvi de lloc, es fa a la Plaça Barcelona' }, ...filler]; await run('2026-12-28');
  const q = state(await draft('Contes')); await editorPublishes('Contes');
  A[0] = { ...A[0], desc: `${A[0].desc}. Avís (30/12/2026): L'acte s'anul·la!` }; const r = await run('2026-12-31'); await run('2027-01-05');
  say(`P1 auto_publish ${on}: a first notice, read and published by the editor; then a second notice cancels it. Public on the day:`, { queueBefore: q, live: await live(), draft: state(await draft('Contes')), queued: r.totals.queued });
}
await reset(); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await editorPublishes('Contes');
A[0] = { ...A[0], desc: "Avís (30/12/2026): L'acte s'anul·la!" }; await run('2026-12-31');
say('P1 control, the cancellation is the first notice:', await live());

for (const why of ['reject', 'correct'] as const) { // P2
  await reset(); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28');
  if (why === 'reject') await G.rejectDraft(await draft('Contes'), 'not for families', '2026-12-28T09:00'); else await editorPublishes('Contes', '2027-01-05T17:00');
  A[0] = { ...A[0], day: '12/01/2027' }; await run('2026-12-30');
  const mid = { live: await live(), draft: state(await draft('Contes')) };
  await run('2027-01-06'); const gone = state(await draft('Contes')); await run('2027-01-07');
  say(`P2 ${why}: the town hall moves it from 5 to 12 January (same number); 30 Dec, then 6 and 7 Jan:`, { mid, draftOn6: gone, liveOn7: await live() });
}

await reset(); src([{ id: 'a' }, { id: 'b', titles_with: ['famili', 'reis'] }]); // P3
A = [{ title: 'Taller de robots', id: '7' }, ...filler]; B = [{ title: 'Taller de robots', id: '7' }, { title: 'Altre reis', id: 'r' }]; await run('2026-12-28');
const p3 = await live(), was = [A[0], B[0]]; A[0] = B[0] = { title: 'CANCEL·LAT Taller de robots', id: '7' }; await run('2026-12-29'); const off = await live();
[A[0], B[0]] = was; await run('2026-12-30'); await run('2026-12-31');
say('P3 cancelled in both feeds, then listed again in both, its title has none of the words of feed b:', { before: p3, cancelled: off, after: await live(), draft: state(await draft('Taller')), blockedBy: (await draft('Taller')).cancelledBy?.replace(at, '') });

await reset(false); A = [{ title: 'Contes' }, ...filler]; await run('2026-11-15'); // P4: older shape
for (const d of await G.listDrafts()) { delete d.feedIds; for (const s of d.sources) delete s.facts; await G.saveDraft(d); }
A = [{ title: 'Contes', id: '7', desc: "Avís (20/12/2026): L'acte s'anul·la!" }, ...filler]; await editorPublishes('Contes'); await run('2026-12-29'); await run('2026-12-30');
say('P4 today\'s config: a November draft published before the first new run; the text already says cancelled:', { live: await live(), draft: state(await draft('Contes')) });

await reset(); A = [{ title: 'Contes', id: '1' }, { title: 'Contes', id: '2' }, ...filler]; await run('2026-12-28'); // P5
A[1] = { ...A[1], hora: '17:00' }; await run('2026-12-29');
say('P5 two entries with the same title, time and place; one moves to 17:00 (both 11:00 and 17:00 take place):', await live());
await editorPublishes('Contes'); await run('2026-12-30');
say('P5 after the editor publishes it, the next run:', { live: await live(), draft: state(await draft('Contes')) });

await reset(); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await editorPublishes('Contes', '2027-01-07T11:00'); // P6
await run('2027-01-05'); const p6 = await live(); await run('2027-01-06');
say('P6 the editor corrected the day from 5 to 7 January; on the 5th and on the 6th:', [p6, await live(), state(await draft('Contes'))]);

say('P7 titles not recognised as cancelled:', ['CANCEL·LAT Contes', 'CANCEL.LAT Contes', 'CANCELAT Contes', 'CANCEL-LAT Contes', 'CANCE\u0140LAT Contes', 'CANCE\u013FLAT Contes', 'CANCEL LAT Contes', 'Contes (cancelled)', 'DESCONVOCAT Contes', 'SUSPESA Contes', 'SUSPENDIDO Contes', 'NO ES FARÀ: Contes', 'Contes - ajornada', 'Contes: queda sense efecte'].filter((t) => !isCancelled(t)));

await reset(); src([{ id: 'a' }, { id: 'b' }]); A = [{ title: 'Contes', id: '7' }, { title: 'Circ', id: '8' }, ...filler]; B = [{ title: 'Reis', id: '9' }]; await run('2026-12-28'); await editorPublishes('Circ'); // P8
src([{ id: 'a', enabled: false }, { id: 'b' }]); A = [{ title: 'CANCEL·LAT Contes', id: '7' }, { title: 'CANCEL·LAT Circ', id: '8' }]; await run('2026-12-29');
say('P8 feed a switched off; public afterwards (Contes published itself, Circ by the editor):', await live());

// P9: random days, clicks and overlapping runs. Rules: public <=> draft published; nothing public whose title says cancelled after a quiet run.
let bad: string[] = [], seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
for (let g = 0; g < 40; g++) {
  await reset(); src([{ id: 'a' }, { id: 'b' }]);
  A = Array.from({ length: 6 }, (_, i) => ({ title: `Acte ${i}`, id: `${i}`, day: '20/01/2027' })); B = A.slice(2).map((e) => ({ ...e })); await run('2026-12-28');
  for (let day = 1; day < 6; day++) {
    for (const e of A) { const x = rnd(); const n = { ...e }; if (x < 0.15) n.title = `CANCEL·LAT ${e.title}`; else if (x < 0.25) n.title = e.title.replace('CANCEL·LAT ', ''); else if (x < 0.4) n.hora = pick(['10:00', '12:00', '17:00']); Object.assign(e, n); const o = B.find((b) => b.id === e.id); if (o && rnd() < 0.9) Object.assign(o, n); }
    const click = async () => { const d = pick(await G.listDrafts()); const x = rnd(), now = `2026-12-${28 + 0}T09:00`; await new Promise((ok) => setTimeout(ok, rnd() * 25)); const f = await G.getDraft(d.id); if (!f) return; if (x < 0.4) { if (!f.cancelledBy) await G.publishDraft({ ...f, edited: true }, 'editor', now); } else if (x < 0.7) await G.unpublish(`s-${d.id}`, now); else await G.rejectDraft(f, 'no', now); };
    slow = 15; const d = `2027-01-0${day}`; await Promise.all([run(d), rnd() < 0.5 ? run(d) : null, click(), click()]); slow = 0;
    const ds = new Map((await G.listDrafts()).map((x) => [x.id, x])); // before the quiet run
    await run(d);
    const pub = new Set((await G.listItems()).map((i) => i.id)); const after = await G.listDrafts();
    for (const x of after) {
      if ((x.status === 'published') !== pub.has(`s-${x.id}`)) bad.push(`g${g} d${day} ${x.item.title.ca} ${x.status} public=${pub.has(`s-${x.id}`)}`);
      const a = A.find((e) => e.id === x.feedIds?.[0].split('#')[1])!, b = B.find((e) => e.id === a.id);
      if (pub.has(`s-${x.id}`) && (isCancelled(a.title) || (b && isCancelled(b.title)))) bad.push(`g${g} d${day} public but cancelled: ${a.title}`);
      const was = ds.get(x.id); if (was?.status === 'rejected' && x.status !== 'rejected') bad.push(`g${g} rejected came back`);
      if (was?.held && x.status === 'published') bad.push(`g${g} taken off, came back`);
    }
  }
}
say('P9 200 random days with overlapping runs and clicks; broken rules:', [bad.length, bad.slice(0, 6)]);

await reset(); // P10: nothing but its own keys
for (const k of ['party:x', 'partyans:x:1', 'partyq:x', 'partyimg:x', 'plan:x', 'group:x', 'profile:x', 'rsvp:x:1', 'secret:guest']) await store().set(k, { keep: k });
A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); A[0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); await run('2027-06-01');
const mine = (await store().list('')).filter((k) => !/^(draft|run|page|catalogue):/.test(k));
say('P10 other keys:', { kept: mine.length === 9 && (await Promise.all(mine.map(async (k) => JSON.stringify(await store().get(k)) === JSON.stringify({ keep: k })))).every(Boolean) });
srv.close();
