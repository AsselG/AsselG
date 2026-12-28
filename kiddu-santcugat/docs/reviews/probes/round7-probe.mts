// Round 7 probes R1-R12: the daily job against a fake town hall. No request leaves this machine.
// Run in kiddu-santcugat:  npm run config && npx tsx --conditions=react-server docs/reviews/probes/round7-probe.mts
import { mkdtempSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
const dir = mkdtempSync(path.join(tmpdir(), 'r7-'));
Object.assign(process.env, { KIDDU_STORE_DIR: path.join(dir, 'store'), KIDDU_TEST_HOOKS: '1', KIDDU_SOURCES_PATH: path.join(dir, 's.json') });
const auto = (on: boolean) => { process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: on }, pipeline: { request_delay_ms: 0 } }); };
type Ev = { title: string; day?: string; to?: string; hora?: string; lloc?: string; x?: string; y?: string; desc?: string };
let A: Ev[] = [], B: Ev[] = [], osm: unknown[] = [], downB = false, slow = 0, refuse = false;
const rss = (l: Ev[]) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>${e.y ?? '41,469'}</y></item>`).join('')}</channel></rss>`;
const srv = http.createServer(async (q, r) => {
  const p = q.url!.split('?')[0];
  if (refuse) { r.statusCode = 403; return r.end(); }
  if (p === '/robots.txt') return r.end('');
  if (slow) await new Promise((ok) => setTimeout(ok, slow));
  if (p === '/b' && downB) { r.statusCode = 503; return r.end(); }
  r.setHeader('content-type', p === '/osm' ? 'application/json' : 'text/xml');
  r.end(p === '/osm' ? JSON.stringify({ elements: osm }) : rss(p === '/a' ? A : B));
});
await new Promise<void>((ok) => srv.listen(0, ok));
const at = `http://localhost:${(srv.address() as AddressInfo).port}`;
const src = (list: string[]) => writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': list.map((x) => ({ id: x, type: x === 'osm' ? 'overpass' : 'rss', url: `${at}/${x}`, enabled: true })) } }));
const { runPipeline } = await import('../../../pipeline/run');
const G = await import('../../../lib/gathering');
const { store } = await import('../../../lib/store');
const { visibleItems } = await import('../../../lib/filters');
const { feedToDraft } = await import('../../../pipeline/feeds');
const { openingHours, osmPlaces } = await import('../../../pipeline/osm');
const reset = async () => { for (const k of await store().list('')) await store().del(k); A = []; B = []; osm = []; downB = false; slow = 0; refuse = false; auto(true); src(['a']); };
const run = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, now });
const live = async () => (await G.listItems()).map((i) => `${i.title.ca} @${i.start ?? 'place'}`).sort();
const D1 = '2026-12-28T05:23', D2 = '2026-12-29T05:23';
const say = (n: string, x: unknown) => console.log(`\n${n}\n  `, typeof x === 'string' ? x : JSON.stringify(x));

await reset(); // R1: most of the agenda is explicitly marked as cancelled
A = Array.from({ length: 8 }, (_, i) => ({ title: `Festa ${i}` })); await run(D1);
A = A.map((e, i) => (i < 6 ? { ...e, title: `CANCEL·LAT. ${e.title}` } : e)); let r = await run(D2);
say('R1 6 of 8 say CANCEL·LAT in the feed; still public:', { live: await live(), status: r.sources[0].status, error: r.sources[0].error });
A = A.map((e, i) => (i < 4 ? e : { ...e, title: `Festa ${i}` })); r = await run('2026-12-30T05:23');
say('R1b control, 4 of 8 cancelled:', await live());

await reset(); // R2: the whole programme moves
A = Array.from({ length: 6 }, (_, i) => ({ title: `Reis ${i}`, hora: '17:30' })); await run(D1);
A = A.map((e) => ({ ...e, hora: '16:00' })); r = await run(D2);
say('R2 all 6 moved from 17:30 to 16:00:', { live: await live(), error: r.sources[0].error });

await reset(); // R2b: three move and three are cancelled
A = Array.from({ length: 6 }, (_, i) => ({ title: `Reis ${i}`, hora: '17:30' })); await run(D1);
A = A.map((e, i) => (i < 3 ? { ...e, hora: '16:00' } : { ...e, title: `CANCEL·LAT. ${e.title}` })); r = await run(D2);
say('R2b 3 moved to 16:00, 3 cancelled:', { live: await live(), error: r.sources[0].error });

await reset(); // R3: cancelled in one feed while the other cannot be read
src(['a', 'b']); A = [{ title: 'Titelles' }, { title: 'Altre' }]; B = [{ title: 'Titelles' }]; await run(D1);
A = [{ title: 'CANCEL·LAT Titelles' }, { title: 'Altre' }]; downB = true; await run(D2);
say('R3 cancelled in feed a, feed b down:', await live());

await reset(); // R4: words
A = ['ANUL·LAT. Contes', 'Posposat: Contes', "S'ajorna: Contes", 'AJORNAT Contes', 'SUSPÈS Contes'].map((title) => ({ title })); await run(D1);
say('R4 published although the title says it is off:', await live());
await reset(); A = [{ title: 'Contes', desc: 'Conta contes.' }]; await run(D1);
A = [{ title: 'Contes', desc: 'ACTIVITAT CANCEL·LADA per la pluja. Conta contes.' }]; await run(D2);
say('R4b the cancellation is in the text, not in the title:', { live: await live(), excerpt: (await G.listDrafts())[0].sources[0].excerpt.split('\n').pop() });
await reset(); A = [{ title: 'Contes', lloc: 'CANCEL·LAT' }]; await run(D1); say('R4c in the place field:', await live());

await reset(); // R5: several days, cancelled on the second
A = [{ title: 'Fira', day: '28/12/2026', to: '05/01/2027' }, { title: 'Altre' }]; await run(D1);
A = [{ title: 'CANCEL·LAT Fira', day: '28/12/2026', to: '05/01/2027' }, { title: 'Altre' }]; await run(D2); await run('2026-12-30T05:23');
const ctx = { now: '2026-12-30T10:00', center: [41.47, 2.08] as [number, number], radiusKm: 8, warnAfterDays: 30, hideAfterDays: 90 };
say('R5 fair 28 Dec-5 Jan cancelled on day 2; "today" on 30 Dec shows:', visibleItems(await G.listItems(), { when: 'today' }, ctx).map((v) => v.item.title.ca));

await reset(); // R6: editor takes an event off while the job is reading
A = [{ title: 'Fora' }, { title: 'Altre' }]; await run(D1); slow = 400;
let id = (await G.listItems()).find((i) => i.title.ca === 'Fora')!.id; let p = run(D2);
await new Promise((ok) => setTimeout(ok, 200)); await G.unpublish(id, D2);
say('R6 right after the editor took it off:', await live()); await p;
say('R6 after the job ended:', { live: await live(), draft: (({ status, held }) => ({ status, held }))((await G.getDraft(id.slice(2)))!) });
await reset(); auto(false); A = [{ title: 'Contes', hora: '11:00' }, { title: 'Altre' }]; await run(D1); slow = 400; p = run(D2);
await new Promise((ok) => setTimeout(ok, 200));
let d = (await G.listDrafts()).find((x) => x.item.title.ca === 'Contes')!;
await G.publishDraft({ ...d, edited: true, item: { ...d.item, start: '2027-01-05T17:00' } }, 'editor', D2); await p; slow = 0;
d = (await G.getDraft(d.id))!;
say('R6b today\'s config: editor corrected 11:00 to 17:00 and published during the run:', { live: await live(), draft: { status: d.status, edited: d.edited, start: d.item.start } });

await reset(); // R7: editor rejects from a queue page opened before the event published itself (what app/api/admin/draft/route.ts does)
auto(false); A = [{ title: 'Dolent' }, { title: 'Altre' }]; await run(D1); auto(true); await run(D2);
d = (await G.listDrafts()).find((x) => x.item.title.ca === 'Dolent')!; await G.saveDraft({ ...d, status: 'rejected', rejectReason: 'no' });
A = [{ title: 'CANCEL·LAT Dolent' }, { title: 'Altre' }]; await run('2026-12-30T05:23');
say('R7 rejected by the editor, then cancelled by the town hall; public:', await live());

await reset(); // R8: the editor's decision and a small change of title
A = [{ title: 'Fora' }, { title: 'Contes', hora: '11:00' }]; await run(D1);
await G.unpublish((await G.listItems()).find((i) => i.title.ca === 'Fora')!.id, D1);
d = (await G.listDrafts('published'))[0]; await G.publishDraft({ ...d, edited: true, item: { ...d.item, start: '2027-01-05T17:00' } }, 'editor', D1);
say('R8 before:', await live());
A = [{ title: 'Fora - 2 funcions' }, { title: 'Contes - EXHAURIT', hora: '11:00' }]; await run(D2);
say('R8 after the town hall adds a few words to both titles:', await live());

await reset(); // R9: a source switched off or replaced
src(['a', 'b']); A = [{ title: 'Altre' }]; B = [{ title: 'Nomes B' }]; await run(D1); src(['a']); B = []; await run(D2);
say('R9 source b removed from the config and the event gone from it:', await live());

await reset(); // R10: OpenStreetMap refuses the server altogether, robots.txt included
src(['osm']); refuse = true; r = await run(D1);
say('R10 403 for everything:', { status: r.sources[0].status, places: (await live()).length });

await reset(); // R11: listed hours that cannot be read
const el = (tags: Record<string, string>) => osmPlaces([{ type: 'node', id: 1, lat: 41.47, lon: 2.08, tags: { leisure: 'playground', name: 'Parc X', ...tags } }], { now: D1, town: 'x' }).map(({ v }) => ({ ...v.item, id: 'x', status: 'published' as const, lat: 41.47, lng: 2.08 }));
for (const h of ['Mo-Su off', 'Sa,Su off', 'Mo-Fr 17:00-20:00 open "school yard"', 'Oct-Mar: Mo-Su 10:00-18:00', 'sunrise-sunset'])
  say(`R11 opening_hours="${h}" -> read as ${JSON.stringify(openingHours(h))}; shown "today":`, visibleItems(el({ opening_hours: h }), { when: 'today' }, ctx).length > 0);
say('R11b tags -> shown today as "Public space, open to everyone":', ['residents', 'destination', 'private'].map((a) => `access=${a}: ${visibleItems(el({ access: a }), { when: 'today' }, ctx).length > 0}`).concat(`fee=yes: ${visibleItems(el({ fee: 'yes' }), { when: 'today' }, ctx).length > 0}`));

await reset(); // R12: nothing but its own keys
for (const k of ['party:x', 'partyans:x:1', 'partyq:x', 'partyimg:x', 'plan:x', 'group:x', 'profile:x', 'rsvp:x:1']) await store().set(k, { keep: k });
const before = JSON.stringify(await Promise.all((await store().list('')).sort().map(async (k) => [k, await store().get(k)])));
src(['a', 'osm']); A = [{ title: 'Contes', day: '28/12/2026' }]; await run(D1); A = [{ title: 'Nou' }]; await run(D2); await run('2027-06-01T05:23');
const mine = (await store().list('')).filter((k) => !/^(draft|run|page|catalogue):/.test(k)).sort();
say('R12 other keys untouched:', { same: JSON.stringify(await Promise.all(mine.map(async (k) => [k, await store().get(k)]))) === before, own: [...new Set((await store().list('')).map((k) => k.split(':')[0]))].sort() });
void feedToDraft; srv.close();
