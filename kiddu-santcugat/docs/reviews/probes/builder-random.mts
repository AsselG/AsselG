// The builder's own random days (after round 12). A fake town hall with one feed that moves to another address, is down or switched off, and a web page read by hand that may be behind; no request leaves this machine. About 45 seconds.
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
let A: Ev[] = [];
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id ?? ''}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const down = new Set<string>(); const srv = http.createServer((q, r) => { const p = q.url!.split('?')[0]; if (down.has(p)) { r.statusCode = 503; return r.end(); } if (p === '/robots.txt') return r.end(''); if (p === '/w') { r.setHeader('content-type', 'text/html'); return r.end(`<html><body>${Math.random()}</body></html>`); } r.setHeader('content-type', 'text/xml'); r.end(rss(A)); });
await new Promise<void>((ok) => srv.listen(0, ok));
const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const src = (list: Record<string, unknown>[]) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': list.map((x) => ({ type: 'rss', url: `${at}/${x.id}`, enabled: true, ...x })) } }));
const { runPipeline } = await import('../../../pipeline/run');
const G = await import('../../../lib/gathering');
const { store } = await import('../../../lib/store');
type D = Awaited<ReturnType<typeof G.listDrafts>>[number];
const reset = async (on: boolean) => { for (const k of await store().list('')) await store().del(k); A = []; auto(on); src([{ id: 'a' }]); };
const run = (day: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now: `${day}T05:23` });
/** A made-up answer for the web page: no model is called. */
const web = (l: Ev[], now: string) => runPipeline({ area: 'sant-cugat', only: 'w', now, extractor: { extract: async () => ({ ok: true, data: { items: l.map((e) => ({ kind: 'event', title: e.title, summary: '', language: 'ca', themes: ['fun'], ageMin: null, ageMax: null, price: null, isFree: null, indoor: true, start: `${e.day!.split('/').reverse().join('-')}T${e.hora}`, end: null, placeName: e.lloc, address: null, town: null, bookingUrl: null, evidence: { title: 'x', date: 'x', price: null, age: null, place: null } })) }, usage: { input: 0, output: 0 } }) } as never });
const press = async (action: 'publish' | 'save', d: D, change: Record<string, unknown> = {}, now = '2026-12-28T09:00') => {
  const read = JSON.stringify(d); Object.assign(d.item, change); d.edited = true; d.updatedAt = now;
  if (action === 'save') { G.decide(d); return G.replaceDraft(d.id, d, read); }
  d.confirmed = d.cancelledBy?.length ? true : undefined; await G.publishDraft(d, 'editor', now, read); return true;
};

// Own random days: events that move, are renamed, cancelled, dropped; second entries in several words; notices; the feed changes address, is down, is switched off; the editor's buttons.
let seed = Number(process.env.SEED ?? 1); const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
const found: string[] = [], hist: string[] = [], seen: Record<string, number> = {}; let days = 0;
const hit = (k: string) => { seen[k] = (seen[k] ?? 0) + 1; }, bad = (id: string, what: string) => found.push(`${what} <<< ${hist.filter((h) => h.startsWith(id)).join(' ; ')}`);
const iso = (e: Ev) => `${e.day!.split('/').reverse().join('-')}T${e.hora}`, cancelled = (e: Ev) => /CANCEL·LAT|Cancel·lat/.test(e.title), bare = (e: Ev) => e.title.replace('CANCEL·LAT ', '').replace(/\. Cancel·lat per pluja/, ' per pluja');
const about = (s: Ev, e: Ev) => s.day === e.day && (bare(s).includes(bare(e)) || bare(e).includes(bare(s)));
const end = Date.now() + 45_000;
for (let g = 0; Date.now() < end; g++) {
  await reset(rnd() < 0.7); let addr = 'a', on = true; const words = { types_with: ['Infantils'], titles_with: ['infantil'] }, put = () => src([{ id: addr, enabled: on, ...words }, { id: 'w', type: 'web' }]); put(); hist.length = 0;
  const mk = (i: number): Ev => ({ title: `Acte infantil ${i}`, id: `${i}`, day: '20/01/2027', lloc: 'Plaça Barcelona', hora: '11:00', desc: '' });
  A = [0, 1, 2, 3, 4].map(mk); A.push(...Array.from({ length: 12 }, (_, i) => ({ title: `Altre infantil ${i}`, id: `f${i}`, day: '20/02/2027' })));
  let snap: Ev[] = [], fresh = true; const told = new Map<string, string>(), answered = new Set<string>(), refused = new Set<string>();
  const read = async (d: string) => { await run(d); fresh = on && !down.size; if (fresh) { snap = A.map((x) => ({ ...x })); for (const a of answered) if (!snap.some((x) => a.endsWith(JSON.stringify(x)))) answered.delete(a); } };
  const entry = (id: string) => snap.find((e) => e.id === id), state = (id: string) => JSON.stringify(entry(id) ?? null);
  const open = (id: string) => { const e = entry(id); return e && !cancelled(e) ? snap.filter((x) => x.id!.startsWith('s') && about(x, e)).map((x) => JSON.stringify(x)).filter((x) => !answered.has(id + x)) : []; };
  const all = (id: string) => { const e = entry(id); return e && !cancelled(e) && snap.some((x) => x.id!.startsWith('s') && about(x, e)); };
  await read('2026-12-28');
  for (let n = 1; n < 9; n++) {
    const d = `2027-01-0${n}`; days++;
    for (let i = 0; i < 5; i++) { const at = A.findIndex((x) => x.id === `${i}`); if (at < 0) { if (rnd() < 0.3) A.push(mk(i)); continue; } if (rnd() > 0.25) continue; const e = A[at], x = rnd();
      if (x < 0.15) e.hora = pick(['11:00', '17:00', '12:00']); else if (x < 0.22) e.day = pick(['20/01/2027', '21/01/2027']); else if (x < 0.34) e.desc = `Avís: canvi ${n}`; else if (x < 0.44) e.desc = ''; else if (x < 0.52) e.title = `Acte ${pick(['infantil', 'de vins'])} ${i}`; else if (x < 0.6) e.lloc = pick(['Plaça Barcelona', 'Teatre Nou']); else if (x < 0.7) e.title = `CANCEL·LAT Acte infantil ${i}`; else if (x < 0.75) A.splice(at, 1); else if (x < 0.8) e.desc = `Text ${n}`;
      else { const k = A.findIndex((y) => y.id === `s${i}`); if (k >= 0) A.splice(k, 1); if ((k < 0 || rnd() < 0.5) && !cancelled(e)) A.push({ ...e, id: `s${i}`, title: pick([`CANCEL·LAT ${e.title}`, `${e.title}. Cancel·lat per pluja`]), hora: pick([e.hora!, '', '12:00']), desc: rnd() < 0.5 ? '' : `v${n}` }); } }
    down.clear(); if (rnd() < 0.12) down.add('/a').add('/b'); if (rnd() < 0.12) addr = addr === 'a' ? 'b' : 'a'; on = on ? rnd() > 0.06 : rnd() < 0.6; put();
    await read(d); for (let i = 0; i < 5; i++) hist.push(`${i} d${n} ${addr}${down.size ? ' down' : ''}${on ? '' : ' off'} ${snap.filter((e) => e.id === `${i}` || e.id === `s${i}`).map((e) => [e.id, e.title, e.day!.slice(0, 2), e.hora, e.lloc!.slice(0, 2), e.desc].join(',')).join(' + ')}`);
    for (let k = 0; k < 3; k++) { const f = pick((await G.listDrafts()).filter((x) => /^\d$/.test(x.feedIds?.[0].split('#')[1] ?? ''))); if (!f) continue; const id = f.feedIds![0].split('#')[1], x = rnd(), e = entry(id); hist.push(`${id} press ${x < 0.55 ? 'publish' : x < 0.65 ? 'save' : x < 0.8 ? 'off' : 'reject'}(${f.status}) ${f.issues.length}`);
      if (x < 0.55) {
        if (open(id).length) { if (f.issues.some((q) => q.includes('second entry'))) hit('second told'); else bad(id, `published without a word about the second entry; ${f.status} ${JSON.stringify(f.issues)}`); }
        if (f.status === 'pending' && all(id) && !f.issues.some((q) => q.includes('second entry')) && f.edited && f.issues.length) hit('second not repeated');
        if (e && !f.unread) for (const df of G.differences(f)) if (df.key === 'when') { hit('difference'); for (const t of df.theirs) if (t.says.start !== iso(e)) bad(id, `"now" ${t.says.start}, the feed says ${iso(e)}`); }
        if (f.status === 'pending' && e && !cancelled(e) && /Avís/.test(e.desc ?? '') && !f.issues.some((q) => q.includes('mentions')) && !(f.edited && !f.issues.length)) bad(id, `the notice is not named; ${JSON.stringify(f.issues)}`);
        if (f.status === 'pending' && f.edited && !f.issues.length) hit('pending without a reason');
        const was = JSON.stringify(f); for (const q of G.differences(f)) if (rnd() < 0.7) G.takeTheirs(f, q.key, q.theirs[0].says);
        f.edited = true; f.confirmed = f.cancelledBy?.length ? true : undefined; await G.publishDraft(f, 'editor', `${d}T09:00`, was); for (const y of open(id)) answered.add(id + y); if (e || !f.unread) told.set(id, state(id)); else told.delete(id); refused.delete(id); }
      else if (x < 0.65) await press('save', f, {}, `${d}T09:00`); else if (x < 0.8) { await G.unpublish(`s-${f.id}`, `${d}T09:00`); told.delete(id); refused.add(id); } else { await G.rejectDraft(f, 'no', `${d}T09:00`); told.delete(id); refused.add(id); } }
    if (rnd() < 0.35) { const e = pick(rnd() < 0.5 ? A.filter((x) => /^\d$/.test(x.id!)) : [0, 1, 2, 3, 4].map(mk)); if (e) { hit('web page read'); hist.push(`${e.id} web ${bare(e)} ${iso(e)}`); await web([{ ...e, title: bare(e) }], `${d}T10:00`); } }
    await read(d); const items = new Map((await G.listItems()).map((i) => [i.id, i])), all0 = await G.listDrafts(), drafts = all0.filter((f) => f.feedIds?.length);
    for (const f of all0) if (!f.feedIds?.length && items.has(`s-${f.id}`)) bad('0', 'only on a web page, published itself');
    if (new Set(drafts.map((f) => f.feedIds![0])).size !== drafts.length) bad('0', 'two drafts for one event');
    for (const f of drafts) { const id = f.feedIds![0].split('#')[1]; if (!/^\d$/.test(id)) continue; const i = items.get(`s-${f.id}`), e = entry(id); if ((f.status === 'published') !== !!i) bad(id, `${f.status}, public ${!!i}`); if (!i) continue; hit(`public ${i.origin}`);
      if (refused.has(id)) bad(id, 'refused, came back');
      if (open(id).length) bad(id, `public (${i.origin}), a second entry says cancelled`);
      if (!fresh) continue;
      if (i.origin === 'auto') { if (!e || cancelled(e) || iso(e) !== i.start || e.lloc !== i.placeName || /Avís/.test(e.desc ?? '')) bad(id, `published itself at ${i.start} ${i.placeName}, the feed says ${JSON.stringify(e)}`); }
      else { const t = told.get(id), same = snap.find((x) => t && JSON.stringify({ ...x, id }) === t), c = state(id) === 'null' && same ? t! : state(id); // the same text under another number is the same entry
        if (t && t !== c && t.replace('CANCEL·LAT ', '') !== c) bad(id, `an editor saw ${t}, now ${c}`); } }
  }
}
console.log(JSON.stringify({ days, seen, broken: found.length, kinds: [...new Set(found.map((x) => x.slice(0, 45)))].slice(0, 12), first: [...new Map(found.map((x) => [x.slice(0, 14), x])).values()].slice(0, 4) }));
process.exit(0);
