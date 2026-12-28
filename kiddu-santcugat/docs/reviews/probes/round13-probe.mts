// Round 13 probes T1-T14 (T14 from the random days) at ff30a70: one feed per town, a new address, web pages read by hand, second entries. A fake town hall; no request leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round13-probe.mts
import { mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'rnd-'));
Object.assign(process.env, { KIDDU_STORE_DIR: path.join(dir, 'store'), KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: path.join(dir, 's.json') });
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
type Ev = { title: string; id?: string; day?: string; to?: string; hora?: string; lloc?: string; desc?: string; tipus?: string };
const feeds: Record<string, Ev[]> = { '/a': [], '/b': [] };
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id ?? ''}</guid><tipus><![CDATA[${e.tipus ?? 'Infantils'}]]></tipus><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Teatre de la Unió'}]]></lloc><x>2,0803</x><y>41,4717</y></item>`).join('')}</channel></rss>`;
let reads = 0;
const srv = http.createServer((q, r) => { const p = q.url!.split('?')[0]; if (p === '/robots.txt') return r.end(''); if (p === '/web') { r.setHeader('content-type', 'text/html'); return r.end(`<p>Contes ${reads++}. Dimarts 5 de gener de 2027 a les 11:00, Teatre de la Unió. Activitat gratuïta.</p>`); } r.setHeader('content-type', 'text/xml'); r.end(rss(feeds[p])); });
await new Promise<void>((ok) => srv.listen(0, ok));
const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const src = (...l: string[]) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': l.map((x) => ({ id: x, type: x === 'web' ? 'web' : 'rss', url: `${at}/${x}`, enabled: true, ...(x === 'b' && { types_with: ['Infantils'], titles_with: ['famili', 'reis'] }) })) } }));
const { runPipeline } = await import('../../../pipeline/run');
const G = await import('../../../lib/gathering');
const { store } = await import('../../../lib/store');
type D = Awaited<ReturnType<typeof G.listDrafts>>[number];
const run = (day: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now: `${day}T05:23` });
/** The owner reads the web page by hand: `npm run pipeline -- --source web`. The answer of the model is made up here. */
const byHand = (day: string, start = '2027-01-05T11:00') => runPipeline({ area: 'sant-cugat', only: 'web', now: `${day}T10:00`, extractor: { extract: async () => ({ ok: true, usage: { input: 0, output: 0 }, data: { items: [{ kind: 'event', title: 'Contes', summary: '', language: 'ca', themes: ['fun'], ageMin: null, ageMax: null, price: null, isFree: null, indoor: true, start, end: null, placeName: 'Teatre de la Unió', address: null, town: null, bookingUrl: null, evidence: { title: 'Contes', date: '5 de gener de 2027 a les 11:00', price: null, age: null, place: 'Teatre de la Unió' } }] } }) } as never });
const filler: Ev[] = [1, 2, 3].map((n) => ({ title: `Altre ${n}`, id: `f${n}`, day: '20/02/2027' }));
const fresh = async (on: boolean, first: Partial<Ev> = {}, ...s: string[]) => { for (const k of await store().list('')) await store().del(k); auto(on); src(...(s.length ? s : ['a'])); feeds['/a'] = [{ title: 'Contes', id: '1', ...first }, ...filler]; feeds['/b'] = []; await run('2026-12-28'); };
const move = (...s: string[]) => { feeds['/b'] = feeds['/a'].map((x) => ({ ...x })); src(...s); };
const drafts = async (t = 'Contes') => (await G.listDrafts()).filter((d) => d.item.title.ca!.includes(t));
const see = async (t = 'Contes') => ({ public: (await G.listItems()).filter((i) => i.title.ca!.includes(t)).map((i) => `${i.title.ca} @${i.start} (${i.origin})`), drafts: (await drafts(t)).map((d) => ({ status: d.status, unread: d.unread, issues: d.issues, second: Object.keys(d.second ?? {}).length || undefined })) });
const say = (n: string, x: unknown) => console.log(`\n${n}\n  `, JSON.stringify(x));
const press = async (d: D, day: string, change: Record<string, unknown> = {}) => { const read = JSON.stringify(d); Object.assign(d.item, change); d.edited = true; d.confirmed = d.cancelledBy?.length ? true : undefined; await G.publishDraft(d, 'editor', `${day}T09:00`, read); };
const drop = (f: string) => { feeds[f] = feeds[f].filter((x) => x.id !== '1'); };

// T1 control: dropped by the feed, then the web page is read by hand.
await fresh(true, {}, 'a', 'web'); drop('/a'); await run('2026-12-29'); await byHand('2026-12-29'); say('T1 dropped, web page by hand, same address:', await see());
// T2 the same, but the feed got its new address in between.
await fresh(true, {}, 'a', 'web'); drop('/a'); await run('2026-12-29'); const t2 = await see(); move('b', 'web'); await run('2026-12-30'); const t2b = await see(); await byHand('2026-12-30'); await run('2026-12-31'); say('T2 dropped, address changed, web page by hand:', { t2, t2b, after: await see() });
// T2c dropped on the very morning of the change
await fresh(true, {}, 'a', 'web'); move('b', 'web'); drop('/b'); await run('2026-12-29'); const t2c = await see(); await byHand('2026-12-29'); const t2c1 = await see(); await run('2026-12-30'); await byHand('2026-12-30'); say('T2c gone on the morning of the new address, then web page by hand, and again a day later:', { t2c, after: t2c1, dayLater: await see() });
// T2d as T2, but an editor had published it
await fresh(true, {}, 'a', 'web'); await press((await drafts())[0], '2026-12-28'); drop('/a'); await run('2026-12-29'); move('b', 'web'); await run('2026-12-30'); await byHand('2026-12-30'); say('T2d as T2, an editor had published it:', await see());
// T2e as T2, cancelled in the title
await fresh(true, {}, 'a', 'web'); feeds['/a'][0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); move('b', 'web'); drop('/b'); await run('2026-12-30'); await byHand('2026-12-30'); say('T2e cancelled in the title, address changed, web page by hand:', await see());
// T3 a notice, then the address changes and the new feed does not list it; web page by hand.
await fresh(true, {}, 'a', 'web'); feeds['/a'][0].desc = 'Avís: es trasllada a dijous'; await run('2026-12-29'); const t3 = await see(); move('b', 'web'); drop('/b'); await run('2026-12-30'); await byHand('2026-12-30'); const t31 = await see(); await run('2026-12-31'); await byHand('2026-12-31'); say('T3 notice, address changed and dropped, web page by hand, and again a day later:', { t3, after: t31, dayLater: await see() });
// T3b the feed is only switched off
await fresh(true, {}, 'a', 'web'); feeds['/a'][0].desc = 'Avís: es trasllada a dijous'; await run('2026-12-29'); src('web'); await run('2026-12-30'); const t3b = await see(); await byHand('2026-12-30'); const t3b1 = await see(); await run('2026-12-31'); await byHand('2026-12-31'); say('T3b notice, feed switched off, web page by hand, and again a day later:', { t3b, after: t3b1, dayLater: await see() });
// T4 the feed moved it; the web page still says the old time.
for (const decided of [false, true]) { await fresh(true, {}, 'a', 'web'); if (decided) await press((await drafts())[0], '2026-12-28'); feeds['/a'][0].hora = '17:00'; await run('2026-12-29'); if (decided) await press((await drafts())[0], '2026-12-29', { start: '2027-01-05T17:00' }); await byHand('2026-12-29'); say(`T4 moved to 17:00, web page by hand says 11:00; decided: ${decided}:`, await see()); }
// T5 confirmed although cancelled; then the new address, saying the same.
for (const change of [false, true]) { await fresh(true); feeds['/a'][0].title = 'CANCEL·LAT Contes'; await run('2026-12-29'); await press((await drafts())[0], '2026-12-29'); await run('2026-12-30'); const b = await see(); if (change) move('b'); await run('2026-12-31'); say(`T5 confirmed although cancelled; new address: ${change}:`, { b, after: await see() }); }
// T6 the category changes to one for adults
for (const decided of [false, true]) { await fresh(true); move('b'); await run('2026-12-29'); if (decided) await press((await drafts())[0], '2026-12-29'); feeds['/b'][0].tipus = 'Conferències i jornades'; await run('2026-12-30'); say(`T6 category "Infantils" to "Conferències"; decided: ${decided}:`, await see()); }
// T7 the old block stays in the file, second: what is over must leave the queue.
for (const kept of [false, true]) { await fresh(false, { day: '30/12/2026' }); move(...(kept ? ['b', 'a'] : ['b'])); feeds['/b'] = filler; for (const d of ['2026-12-29', '2026-12-31', '2027-01-20']) await run(d); say(`T7 old block kept as second: ${kept}; event of 30 Dec on 20 Jan:`, await see()); }
// T8 second entry answered, then the new address
await fresh(true); feeds['/a'].push({ title: 'Contes. Cancel·lat per pluja', id: '2' }); await run('2026-12-29'); const t8 = await see(); await press((await drafts())[0], '2026-12-29'); await run('2026-12-30'); move('b'); await run('2026-12-31'); say('T8 second entry answered, then the new address:', { t8, after: await see() });
// T9 two screenings, known; one is cancelled. And the same when both are new.
await fresh(true); feeds['/a'].push({ title: 'Contes', id: '2', hora: '19:00' }); await run('2026-12-29'); feeds['/a'].at(-1)!.title = 'CANCEL·LAT Contes'; await run('2026-12-30'); say('T9 known screening of 19:00 cancelled:', await see());
// T9b known screening is cancelled and its time is removed at the same moment
feeds['/a'].at(-1)!.hora = ''; await run('2026-12-31'); say('T9b ... and its entry loses the time:', await see());
// T9c moved: a new entry at 17:00, the old one cancelled
await fresh(true); feeds['/a'][0].title = 'CANCEL·LAT Contes'; feeds['/a'].push({ title: 'Contes', id: '2', hora: '17:00' }); await run('2026-12-29'); say('T9c cancelled at 11:00, new entry at 17:00:', await see());
// T10 a short general title
await fresh(true, { title: 'Concert familiar de Reis' }); feeds['/a'].push({ title: 'CANCEL·LAT Concert', id: '2', tipus: 'Música', hora: '22:00', lloc: 'Sala de Jazz' }); await run('2026-12-29'); say('T10 "CANCEL·LAT Concert" for adults on the same day:', await see('Concert'));
// T11 feed off and on
await fresh(true); await press((await drafts('Altre 1'))[0], '2026-12-28'); src('web'); await run('2026-12-29'); const off = await see(''); src('a'); await run('2026-12-30'); say('T11 off / on again:', { off, on: await see('') });
// T11b switched off, cancelled meanwhile, on again
await fresh(true); await press((await drafts())[0], '2026-12-28'); src('web'); await run('2026-12-29'); feeds['/a'][0].title = 'CANCEL·LAT Contes'; src('a'); await run('2026-12-30'); say('T11b cancelled while off:', await see());
// T12 an event that is over gets a second entry
await fresh(true, { day: '30/12/2026' }); await press((await drafts())[0], '2026-12-28'); feeds['/a'].push({ title: 'CANCEL·LAT Contes', id: '2', day: '30/12/2026' }); await run('2026-12-31'); say('T12 second entry the day after:', await see());
// T14 the feed is off; the editor publishes; the feed is read again, and the town hall has dropped the event meanwhile.
for (const [how, back] of [['same address', 'a'], ['new address', 'b']]) for (const pause of [true, false]) {
  await fresh(true); await press((await drafts())[0], '2026-12-28'); if (pause) { src(); await run('2026-12-29'); const told = await see(); await press((await drafts())[0], '2026-12-29'); if (how === 'new address') say('T14 what the editor is told while it is off:', told); }
  move(back); drop('/a'); drop('/b'); for (const d of ['2026-12-30', '2026-12-31', '2027-01-05']) await run(d); say(`T14 off for a day, then published by the editor: ${pause}; read again at the ${how}, which no longer lists it; morning of 5 Jan:`, await see()); }
// T13 the documents of families
const kinds = ['party:x', 'partyans:x:1', 'partyq:x', 'partyimg:x', 'plan:x', 'group:x', 'profile:x', 'rsvp:x:1', 'secret:guest']; await fresh(true); for (const k of kinds) await store().set(k, { keep: k }); feeds['/a'].push({ title: 'CANCEL·LAT Contes', id: '2' }); await run('2026-12-29'); move('b', 'a'); await run('2026-12-30'); src(); await run('2027-01-03'); src('a'); await run('2027-12-01');
const kept = (await store().list('')).filter((k) => !/^(draft|run|page|catalogue):/.test(k)); say('T13 documents of families unchanged:', kept.length === 9 && (await Promise.all(kept.map(async (k) => JSON.stringify(await store().get(k)) === JSON.stringify({ keep: k })))).every(Boolean));
srv.close();
