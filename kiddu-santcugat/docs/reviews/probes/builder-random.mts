// The builder's own random days (after round 11). A fake town hall with two feeds; no request leaves this machine. About 45 seconds.
// Run in kiddu-santcugat:  npm run config && SEED=1 npx tsx --conditions=react-server docs/reviews/probes/builder-random.mts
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

// Own random days: two feeds that may disagree, be down, be deleted and come back; second entries; notices; renamed out of the words; the editor's buttons.
let seed = Number(process.env.SEED); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
const log = new Map<string, string>(), hist: string[] = [], found: string[] = []; const bad = { push: (y: string) => { const id = y.match(/ (\d): /)![1]; log.set(y, hist.filter((h) => h.startsWith(id)).join(' ; ')); found.push(y); } }, seen: Record<string, number> = {}; let days = 0; const hit = (k: string) => { seen[k] = (seen[k] ?? 0) + 1; };
const iso = (e: Ev) => `${e.day!.split('/').reverse().join('-')}T${e.hora ?? '11:00'}`, cancelled = (e: Ev) => e.title.startsWith('CANCEL'), same = (x: Ev, y: Ev) => iso(x) === iso(y) && x.lloc === y.lloc && x.title.replace('CANCEL·LAT ', '') === y.title;
const end = Date.now() + 45_000;
for (let g = 0; Date.now() < end; g++) {
  await reset(rnd() < 0.7); const feedB = { id: 'b', titles_with: ['infantil'] }; let onB = true; src([{ id: 'a' }, feedB]);
  const mk = (i: number): Ev => ({ title: `Acte infantil ${i}`, id: `${i}`, day: '20/01/2027', lloc: 'Plaça Barcelona', hora: '11:00', desc: '' });
  A = [0, 1, 2, 3, 4].map(mk); B = [1, 2, 3, 4].map(mk); const pad = Array.from({ length: 12 }, (_, i) => ({ title: `Altre infantil ${i}`, id: `f${i}`, day: '20/02/2027' })); A.push(...pad); B.push(...pad.map((x) => ({ ...x })));
  const snap: Record<string, Ev[]> = {}, told = new Map<string, Record<string, string>>(), answered = new Set<string>(), met = new Map<string, Set<string>>(), refused = new Set<string>();
  const read = async (d: string) => { await run(d); if (!down.has('/a')) snap.a = A.map((x) => ({ ...x })); if (onB) { if (!down.has('/b')) snap.b = B.map((x) => ({ ...x })); } else delete snap.b; for (const e of Object.values(snap).flat()) if (e.id!.startsWith('s')) { const id = e.id!.slice(1); met.set(id, (met.get(id) ?? new Set()).add(JSON.stringify(e))); } };
  await read('2026-12-28');
  hist.length = 0;
  const entry = (f: string, id: string) => snap[f]?.find((e) => e.id === id), state = (id: string) => Object.fromEntries(Object.keys(snap).map((f) => [f, JSON.stringify(entry(f, id) ?? null)]));
  const openSeconds = (id: string) => Object.keys(snap).flatMap((f) => { const e = entry(f, id); return e && !cancelled(e) ? snap[f].filter((x) => x.id!.startsWith('s') && cancelled(x) && same(x, e)).map((x) => JSON.stringify(x)) : []; }).filter((x) => !answered.has(`${id}${x}`));
  for (let n = 1; n < 9; n++) {
    const d = `2027-01-0${n}`; days++;
    for (let i = 0; i < 5; i++) for (const l of [A, B]) { const e = l.find((x) => x.id === `${i}`); if (!e || rnd() > 0.13) continue; const o = (l === A ? B : A).find((x) => x.id === e.id), x = rnd(); const c: Partial<Ev> = x < 0.2 ? { hora: pick(['11:00', '17:00', '12:00']) } : x < 0.35 ? { desc: `Avís: canvi ${n}` } : x < 0.45 ? { desc: '' } : x < 0.55 ? { title: `Acte ${pick(['infantil', 'de vins'])} ${i}` } : x < 0.65 ? { lloc: pick(['Plaça Barcelona', 'Teatre Nou']) } : x < 0.75 ? { title: `CANCEL·LAT Acte infantil ${i}` } : x < 0.85 ? { desc: `Text ${n}` } : {};
      Object.assign(e, c); if (o && rnd() < 0.7) Object.assign(o, c); if (x >= 0.85 && !cancelled(e)) { const s = { ...e, title: `CANCEL·LAT ${e.title}`, id: `s${i}`, desc: rnd() < 0.5 ? '' : `v${n}` }; const at = l.findIndex((y) => y.id === s.id); if (at >= 0) l[at] = s; else l.push(s); } }
    down.clear(); if (rnd() < 0.1) down.add('/a'); if (rnd() < 0.15) down.add('/b');
    if (rnd() < 0.08) { onB = !onB; src(onB ? [{ id: 'a' }, feedB] : [{ id: 'a' }]); }
    await read(d); for (let i = 0; i < 5; i++) hist.push(`${i} d${n} ${[...down]}${onB ? '' : ' noB'} ${Object.keys(snap).map((f) => f + ':' + snap[f].filter((e) => e.id === `${i}` || e.id === `s${i}`).map((e) => [e.id, e.title.replace('Acte infantil', 'AI'), e.hora, e.lloc!.slice(0, 2), e.desc].join(',')).join('+')).join(' ')}`);
    for (let k = 0; k < 3; k++) { const f = pick((await G.listDrafts()).filter((x) => /^\d$/.test(x.feedIds![0].split('#')[1]))); if (!f) continue; const id = f.feedIds![0].split('#')[1], x = rnd(); hist.push(`${id} press ${x < 0.55 ? 'publish' : x < 0.65 ? 'save' : x < 0.8 ? 'off' : 'reject'}(${f.status}) ${f.issues.length}`);
      if (x < 0.55) { for (const s of openSeconds(id)) { if (!f.issues.some((q) => q.includes('second entry')) ) bad.push(`g${g} d${n} ${id}: ${f.status}, published without a word about the second entry; ${JSON.stringify(f.issues)}`); else hit('second told'); }
        const starts = Object.keys(snap).map((q) => entry(q, id)).filter((e) => e).map((e) => iso(e!)); if (!f.unread) for (const df of G.differences(f)) if (df.key === 'when') { hit('difference'); for (const t of df.theirs) if (!starts.includes(t.says.start!)) bad.push(`g${g} d${n} ${id}: "now" ${t.says.start}, the feeds say ${starts}`); }
        if (f.status === 'pending' && Object.keys(snap).some((q) => { const e = entry(q, id); return e && !cancelled(e) && /Avís/.test(e.desc ?? ''); }) && !f.issues.some((q) => q.includes('mentions'))) bad.push(`g${g} d${n} ${id}: the notice is not named; ${JSON.stringify(f.issues)}`);
        const was = JSON.stringify(f), df = G.differences(f); for (const q of df) if (rnd() < 0.7) G.takeTheirs(f, q.key, q.theirs[0].says);
        f.edited = true; f.confirmed = f.cancelledBy?.length ? true : undefined; await G.publishDraft(f, 'editor', `${d}T09:00`, was); for (const y of met.get(id) ?? []) answered.add(`${id}${y}`); told.set(id, state(id)); refused.delete(id); }
      else if (x < 0.65) await press('save', f, {}, `${d}T09:00`); else if (x < 0.8) { await G.unpublish(`s-${f.id}`, `${d}T09:00`); told.delete(id); refused.add(id); } else { await G.rejectDraft(f, 'no', `${d}T09:00`); told.delete(id); refused.add(id); } }
    await read(d); const items = new Map((await G.listItems()).map((i) => [i.id, i]));
    for (const f of await G.listDrafts()) { const id = f.feedIds![0].split('#')[1]; if (!/^\d$/.test(id)) continue; const i = items.get(`s-${f.id}`); if ((f.status === 'published') !== !!i) bad.push(`g${g} d${n} ${id}: ${f.status}, public ${!!i}`); if (!i) continue; hit(`public ${i.origin}`);
      if (refused.has(id)) bad.push(`g${g} d${n} ${id}: refused, came back`);
      if (openSeconds(id).length && i.origin === 'auto') bad.push(`g${g} d${n} ${id}: public, second entry says cancelled`);
      if (i.origin === 'auto') { const now = Object.keys(snap).filter((q) => !down.has(`/${q}`)).map((q) => entry(q, id)).filter((e) => e) as Ev[]; for (const e of now) if (cancelled(e) || iso(e) !== i.start || e.lloc !== i.placeName) bad.push(`g${g} d${n} ${id}: auto ${i.start} ${i.placeName}, a feed says ${JSON.stringify(e)}`); if (Object.keys(snap).some((q) => /Avís/.test(entry(q, id)?.desc ?? ''))) bad.push(`g${g} d${n} ${id}: auto, but a feed has a notice`); }
      else { const t = told.get(id), c = state(id); for (const q of Object.keys(c)) if (t && q in t && t[q] !== c[q] && t[q].replace('CANCEL·LAT ', '') !== c[q] && c[q] !== 'null') bad.push(`g${g} d${n} ${id}: decided on ${t[q]}, now ${c[q]}`); if (openSeconds(id).length) bad.push(`g${g} d${n} ${id}: editor's, a newer second entry says cancelled`); } }
  }
}
console.log(JSON.stringify({ days, seen, broken: found.length, kinds: [...new Set(found.map((x) => x.replace(/^g\d+ d\d+ \d: /, '').slice(0, 45)))].slice(0, 12), first: [...new Map(found.reverse().map((x) => [x.replace(/^g\d+ d\d+ \d: /, '').slice(0, 14), x])).values()].map((x) => `${x} <<< ${log.get(x) ?? ''}`) }));
process.exit(0);
