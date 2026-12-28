// Round 9 probes Q1-Q12: is an editor's decision really tied to what the source said? A fake town hall; no request leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round9-probe.mts [folder with kids.xml and town.xml, for Q10]
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'r9-')), saved = process.argv[2];
Object.assign(process.env, { KIDDU_STORE_DIR: path.join(dir, 'store'), KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: path.join(dir, 's.json') });
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
type Ev = { title: string; id?: string; day?: string; to?: string; hora?: string; lloc?: string; desc?: string; x?: string };
let A: Ev[] = [], B: Ev[] = [], slow = 0, real = false;
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id ?? ''}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const srv = http.createServer(async (q, r) => {
  const p = q.url!.split('?')[0]; if (p === '/robots.txt') return r.end('');
  if (slow) await new Promise((ok) => setTimeout(ok, Math.random() * slow));
  r.setHeader('content-type', 'text/xml'); r.end(real ? readFileSync(path.join(saved, p === '/a' ? 'kids.xml' : 'town.xml')) : rss(p === '/a' ? A : B));
});
await new Promise<void>((ok) => srv.listen(0, ok));
const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const src = (list: Record<string, unknown>[]) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': list.map((x) => ({ type: 'rss', url: `${at}/${x.id}`, enabled: true, ...x })) } }));
const { runPipeline } = await import('../../../pipeline/run');
const G = await import('../../../lib/gathering');
const { store } = await import('../../../lib/store');
const { feedToDraft, isCancelled, parseRss } = await import('../../../pipeline/feeds');
type D = Awaited<ReturnType<typeof G.listDrafts>>[number];
const filler: Ev[] = [1, 2, 3].map((n) => ({ title: `Altre ${n}`, id: `f${n}`, day: '20/02/2027' }));
const reset = async (on = true) => { for (const k of await store().list('')) await store().del(k); A = []; B = []; slow = 0; real = false; auto(on); src([{ id: 'a' }]); };
const run = (day: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now: `${day}T05:23` });
const live = async () => (await G.listItems()).filter((i) => !i.title.ca!.startsWith('Altre')).map((i) => `${i.title.ca} @${i.start} (${i.origin})`).sort();
const draft = async (t: string) => (await G.listDrafts()).find((d) => d.item.title.ca!.includes(t))!;
const state = (d?: D | null) => d ? { status: d.status, edited: d.edited, held: d.held, start: d.item.start, issues: d.issues, cancelledBy: d.cancelledBy && [d.cancelledBy].flat().map((x) => x.replace(at, '')) } : 'no draft';
const say = (n: string, x: unknown) => console.log(`\n${n}\n  `, typeof x === 'string' ? x : JSON.stringify(x));
/** Exactly what app/api/admin/draft/route.ts does after its `seen` check. */
const press = async (action: 'publish' | 'save', d: D, o: { start?: string; confirm?: boolean; now?: string } = {}) => {
  const read = JSON.stringify(d), now = o.now ?? '2026-12-28T09:00'; if (o.start) d.item.start = o.start; d.edited = true; d.updatedAt = now;
  if (action === 'save' || (d.cancelledBy?.length && !o.confirm)) { G.decide?.(d); return G.replaceDraft(d.id, d, read); }
  delete d.cancelledBy; try { await G.publishDraft(d, 'editor', now, read); return true; } catch (e) { if (e instanceof G.ChangedError) return false; throw e; }
};

for (const gap of ['title says AJORNAT, old day kept', 'taken off the agenda']) for (const what of ['reject', 'correct 11:00 to 17:00', 'take off']) { // Q1
  await reset(); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28');
  if (what === 'reject') await G.rejectDraft(await draft('Contes'), 'not for families', '2026-12-28T09:00'); else if (what === 'take off') await G.unpublish(`s-${(await draft('Contes')).id}`, '2026-12-28T09:00'); else await press('publish', await draft('Contes'), { start: '2027-01-05T17:00' });
  if (gap.startsWith('title')) A[0] = { ...A[0], title: 'AJORNAT Contes' }; else A.shift();
  await run('2027-01-04'); await run('2027-01-06'); const mid = state(await draft('Contes'));
  A = [{ title: 'Contes', id: '7', day: '19/01/2027' }, ...filler]; await run('2027-01-08');
  say(`Q1 ${what}; postponed (${gap}); on 8 January the same number has a new day, 19 January, 11:00:`, { draftOn6: mid, live: await live(), draft: state(await draft('Contes')) });
}

for (const n of [1, 2]) { // Q2
  await reset(false); src([{ id: 'a' }, ...(n === 2 ? [{ id: 'b' }] : [])]); A = [{ title: 'Circ', id: '8' }, ...filler]; B = [{ title: 'Altre reis', id: '9' }]; await run('2026-12-28'); await press('publish', await draft('Circ'));
  src([{ id: 'a', enabled: false }, ...(n === 2 ? [{ id: 'b' }] : [])]); A[0] = { title: 'CANCEL·LAT Circ', id: '8' }; await run('2026-12-29'); await run('2026-12-30');
  say(`Q2 today's config, ${n} source(s) in the file, the first is switched off, then Circ is cancelled:`, { live: await live(), draft: state(await draft('Circ')) });
}

await reset(false); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); // Q3
A[0] = { ...A[0], hora: '17:00' }; await run('2026-12-29'); const q3 = state(await draft('Contes')); A[0] = { ...A[0], hora: '11:00' }; await run('2026-12-30');
say('Q3 moved to 17:00, then back to 11:00, before the editor looked. The question on the review page:', { on29: q3, on30: state(await draft('Contes')), feedSays: (await draft('Contes')).sources[0].facts });

await reset(false); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); A[0] = { title: 'CANCEL·LAT Contes', id: '7' }; await run('2026-12-29'); // Q4
await press('publish', await draft('Contes'), { confirm: true }); const q4 = await live(); await G.unpublish(`s-${(await draft('Contes')).id}`, '2026-12-30T09:00'); await run('2026-12-31');
const q4d = state(await draft('Contes')); await press('publish', await draft('Contes')); await run('2027-01-01');
say('Q4 confirmed although cancelled; then taken off again (the organiser called: cancelled after all). Does the next Publish still warn?', { confirmed: q4, afterTakingOff: q4d, publishedWithoutTheBox: await live() });

await reset(); A = [{ title: 'Contes', id: '1' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); // Q5
A.push({ title: 'CANCEL·LAT Contes', id: '2' }); await run('2026-12-29'); const q5 = [await live(), state(await draft('Contes'))]; await press('publish', await draft('Contes')); await run('2026-12-30');
say('Q5 number 1 takes place; a new entry number 2, same title, time and place, arrives already cancelled:', { on29: q5, publishedAgain_on30: await live() });

await reset(); src([{ id: 'a' }, { id: 'b' }]); A = [{ title: 'Contes', id: '7' }, ...filler]; B = [...A]; await run('2026-12-28'); // Q6
A[0] = B[0] = { title: 'CANCEL·LAT Contes', id: '7' }; await run('2026-12-29'); A[0] = { title: 'Contes', id: '7' }; B = [...filler]; await run('2026-12-30'); await run('2026-12-31');
say('Q6 cancelled in both feeds, then feed b drops it and feed a lists it again:', { live: await live(), draft: state(await draft('Contes')) });

await reset(false); A = [{ title: 'Contes', id: '7', hora: 'Matí' }, { title: 'Circ', id: '8' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes'), { start: '2027-01-05T11:00' }); await press('publish', await draft('Circ')); // Q7
await run('2027-01-04'); A = [...filler]; await run('2027-01-05');
say('Q7 taken off the agenda the evening before. Circ had a time in the feed; for Contes ("Matí") the editor filled in 11:00. Public on the day:', await live());

const later = ["Avís: l'activitat es trasllada al Teatre Mira-sol", 'Avís (04/01/2027): es trasllada al Teatre Mira-sol', "ATENCIÓ: l'acte passa a les 17 h", 'Nou horari: 17 h', 'Nova data: 12 de gener', 'Nova ubicació: Teatre Mira-sol', "S'ha hagut d'anul·lar", 'Suspès per pluja', "L'acte no es durà a terme", 'No es fa per mal temps', 'Aforament complet']; const q8: string[] = []; // Q8
for (const desc of later) { await reset(false); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); A[0] = { ...A[0], desc }; await run('2027-01-05'); if ((await live()).length) q8.push(desc); }
say('Q8 published by an editor, then this text appears. Not noticed:', q8);

await reset(false); A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); A[0] = { ...A[0], x: '2,0400' }; await run('2026-12-29'); // Q9
say('Q9 only the point on the map moved, 3.5 km:', { live: await live(), publicLng: (await G.listItems()).find((i) => i.title.ca === 'Contes')?.lng, feedLng: 2.04 });

if (saved && existsSync(path.join(saved, 'kids.xml'))) for (const on of [false, true]) { // Q10
  await reset(false); real = true; await run('2026-12-28');
  for (const d of await G.listDrafts()) { delete d.feedIds; for (const s of d.sources) { delete s.facts; delete s.until; } await G.saveDraft(d); } // the shape of 15 November
  const n0 = (await G.listDrafts()).length; auto(on);
  if (on) src([{ id: 'a' }, { id: 'b', titles_with: ['famili', 'infant', 'infantil', 'nens', 'canalla', 'titelles', 'contes', 'reis', 'patge', 'patgessa', 'fanalets', 'trenet', 'cinema de nadal', 'una hora de magia'], titles_without: ['va x tu', 'va per tu', 'joves', 'adults', 'sorteig', 'conferencia', 'xerrada'] }]);
  const r = await run('2026-12-28'); const marks = new Map((await G.listDrafts()).map((d) => [d.id, G.seenOf?.(d)])); await run('2026-12-28'); await run('2026-12-29'); const quiet = (await G.listDrafts()).filter((d) => marks.get(d.id) !== G.seenOf?.(d)).length; const feed = new Map([...parseRss(readFileSync(path.join(saved, 'town.xml'), 'utf8')), ...parseRss(readFileSync(path.join(saved, 'kids.xml'), 'utf8'))].map((f) => [f.guid, f]));
  const items = await G.listItems(), ds = new Map((await G.listDrafts()).map((d) => [`s-${d.id}`, d]));
  const wrong = items.filter((i) => { const f = feed.get(ds.get(i.id)!.feedIds![0].split('#')[1])!, v = feedToDraft(f, { now: '', places: [], defaultTown: '' }).item; return v.start !== i.start || v.placeName !== i.placeName || (v.lat != null && v.lat !== i.lat); });
  say(`Q10 today's real agenda over old-shape drafts, ${on ? 'proposed' : "today's"} settings:`, { draftsBefore: n0, errors: r.sources.map((s) => s.error), after: ds.size, public: items.length, differFromFeed: wrong.map((i) => i.title.ca), marksChangedByAQuietMorning: quiet, waiting: [...ds.values()].filter((d) => d.status === 'pending').slice(0, 6).map((d) => [d.item.title.ca, d.issues]) });
}

// Q11: random days with the editor's real buttons (publish, confirm, save, correct, reject, take off), moves to later days, two feeds, overlapping runs.
const bad: string[] = []; let days = 0, presses = 0, seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
const end = Date.now() + (process.env.SKIP_RANDOM ? 0 : 40_000);
for (let g = 0; g < 200 && Date.now() < end; g++) {
  await reset(rnd() < 0.7); src([{ id: 'a' }, { id: 'b' }]);
  A = Array.from({ length: 6 }, (_, i) => ({ title: `Acte ${i}`, id: `${i}`, day: '20/01/2027' })); B = A.slice(2).map((e) => ({ ...e })); await run('2026-12-28');
  const refused = new Set<string>(), told = new Map<string, string>();
  const says = (id: string) => [A, B].map((l) => { const e = l.find((x) => x.id === id); return e ? [isCancelled(e.title), e.day, e.hora ?? '11:00', /Avís/.test(e.desc ?? '') ? e.desc : ''].join() : '-'; }).join(' / ');
  for (let day = 1; day < 8; day++) {
    days++;
    for (const e of A) { const x = rnd(), n = { ...e }; if (x < 0.12) n.title = `CANCEL·LAT Acte ${e.id}`; else if (x < 0.25) n.title = `Acte ${e.id}`; else if (x < 0.35) n.hora = pick(['10:00', '12:00', '17:00']); else if (x < 0.42) n.day = pick(['21/01/2027', '28/01/2027']); else if (x < 0.5) n.desc = `Avís (0${day}/01/2027): canvi de lloc ${day}`; Object.assign(e, n); const o = B.find((b) => b.id === e.id); if (o) Object.assign(o, n); }
    const d = `2027-01-0${day}`; slow = 12; await Promise.all([run(d), rnd() < 0.4 ? run(d) : null]); slow = 0;
    for (let c = 0; c < 2; c++) { // after the job, the editor
      const f = pick(await G.listDrafts()), id = f.feedIds![0].split('#')[1], x = rnd(); presses++;
      if (x < 0.55) { if (await press('publish', f, { confirm: rnd() < 0.5, now: `${d}T09:00` })) { if ((await G.getDraft(f.id))!.status === 'published') { refused.delete(id); told.set(id, says(id)); } } }
      else if (x < 0.65) await press('save', f, { now: `${d}T09:00` });
      else if (x < 0.8) { await G.unpublish(`s-${f.id}`, `${d}T09:00`); refused.add(id); told.delete(id); }
      else { await G.rejectDraft(f, 'no', `${d}T09:00`); refused.add(id); told.delete(id); }
    }
    await run(d); const pub = new Map((await G.listItems()).map((i) => [i.id, i]));
    for (const f of await G.listDrafts()) {
      const id = f.feedIds![0].split('#')[1], e = A.find((y) => y.id === id)!, i = pub.get(`s-${f.id}`);
      if ((f.status === 'published') !== !!i) bad.push(`g${g} d${day} ${id}: ${f.status}, public ${!!i}`);
      if (i && refused.has(id)) bad.push(`g${g} d${day} ${id}: refused, came back`);
      if (i?.origin === 'auto' && (i.start !== `${e.day!.split('/').reverse().join('-')}T${e.hora ?? '11:00'}` || isCancelled(e.title))) bad.push(`g${g} d${day} ${id}: auto, not what the feed says`);
      if (i?.origin === 'editor' && told.get(id) !== says(id) && told.get(id)?.replaceAll('true', 'false') !== says(id)) bad.push(`g${g} d${day} ${id}: decided on "${told.get(id)}", source says "${says(id)}"`);
    }
  }
}
say('Q11 random days; broken rules:', { days, presses, broken: bad.length, first: bad.slice(0, 6) });

await reset(); // Q12
for (const k of ['party:x', 'partyans:x:1', 'partyq:x', 'partyimg:x', 'plan:x', 'group:x', 'profile:x', 'rsvp:x:1', 'secret:guest']) await store().set(k, { keep: k });
A = [{ title: 'Contes', id: '7' }, ...filler]; await run('2026-12-28'); await press('publish', await draft('Contes')); A[0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); src([{ id: 'b' }]); B = [{ title: 'Altre z', id: 'z', day: '20/09/2027' }]; await run('2027-01-02'); await run('2027-06-01');
const mine = (await store().list('')).filter((k) => !/^(draft|run|page|catalogue):/.test(k));
say('Q12 documents of families after the runs, unchanged:', mine.length === 9 && (await Promise.all(mine.map(async (k) => JSON.stringify(await store().get(k)) === JSON.stringify({ keep: k })))).every(Boolean));
srv.close();
