// Round 17: scripts/read-places.mts itself with the live version's pipeline, made-up change files and a local store. Every other host is refused.
//   npx tsx docs/reviews/probes/round17-replay.mts <folder with the live version: git archive d3d274c, npm ci, npm run config>
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
const live = path.resolve(process.argv[2]), here = process.cwd(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'round17-')), shim = path.join(dir, 'shim.mjs');
fs.writeFileSync(shim, `import fs from 'node:fs'; const D=process.env.DAYS;
globalThis.fetch=async(i)=>{const u=new URL(i instanceof Request?i.url:String(i)); if(!u.hostname.startsWith('osm-planet'))throw new Error('refused '+u.hostname);
const f=D+'/'+(u.pathname.endsWith('state.txt')?'state.txt':Number(u.pathname.split('/day/')[1].replace(/\\D/g,''))); return fs.existsSync(f)?new Response(fs.readFileSync(f)):new Response(null,{status:404});};`);
const run = (cwd: string, script: string, env: Record<string, string>) => new Promise<string>((done) => {
  const e: NodeJS.ProcessEnv = { ...process.env, KIDDU_TEST_HOOKS: '1', NODE_NO_WARNINGS: '1', NODE_OPTIONS: `--import file://${shim}`, ...env };
  delete e.KIDDU_BLOBS_SITE_ID; delete e.KIDDU_BLOBS_TOKEN;
  if (!e.KIDDU_STORE_DIR?.startsWith(dir)) throw new Error('not a local store');
  execFile(path.join(here, 'node_modules/.bin/tsx'), ['--conditions=react-server', script], { cwd, env: e, encoding: 'utf8' }, (x, o, err) => done(o.trim() + (x ? ` [exit ${x.code}] ${o ? '' : err.slice(0, 300)}` : '')));
});
type E = { type: string; id: number; tags: Record<string, string>; center: { lat: number; lon: number } };
const extract = JSON.parse(fs.readFileSync(path.join(live, 'data/osm-extract.json'), 'utf8')) as { elements: E[] };
const helper = path.join(dir, 'helper.mts'), LIB = 'Biblioteca Central Gabriel Ferrater', B = 'Tirolina del Parc Central';
fs.writeFileSync(helper, `const g=await import(process.cwd()+'/lib/gathering.ts'); if(process.env.PUBLISH) for(const d of await g.listDrafts('pending')) await g.publishDraft(d,'editor','2026-12-31T18:00');
const i=await g.listItems(), w=await g.listDrafts('pending'); console.log(i.length+' public, '+w.length+' waiting; '+${JSON.stringify([LIB, B])}.map(t=>{const p=i.find(x=>x.title.ca===t);return t+': '+(p?'PUBLIC at '+p.lat+', checked '+p.lastChecked:'off');}).join('; ')+w.map(d=>'; waiting: '+d.item.title.ca+' at '+d.item.lat+' '+JSON.stringify(d.issues)).join(''));`);
async function start(name: string, files: Record<number, string>, missing: number[] = []) {
  const slug = name.slice(0, 2).trim(), days = path.join(dir, `${slug}-days`), st = path.join(dir, slug), log = [`\n== ${name}`]; fs.mkdirSync(days); fs.mkdirSync(st);
  const put = (k: string, v: unknown) => fs.writeFileSync(path.join(st, `${encodeURIComponent(k)}.json`), JSON.stringify(v)); // made-up family records, and the copy as 357ac97 wrote it (no "from")
  for (const k of ['party:x1', 'partyans:x1:a', 'partyq:x1:q', 'plan:p1']) put(k, { made: 'up', k });
  put('osmcopy:sant-cugat', { ...extract, date: '2026-12-30' });
  const env = { KIDDU_STORE_DIR: st, DAYS: days }, family = () => createHash('sha256').update(fs.readdirSync(st).filter((f) => /^(party|plan)/.test(f)).sort().map((f) => f + fs.readFileSync(path.join(st, f))).join()).digest('hex');
  const upTo = (n: number, gaps: number[]) => { for (let i = 5180; i <= 5223 + n; i++) fs.writeFileSync(path.join(days, String(i)), gzipSync(`<osmChange version="0.6">${files[i - 5223] ?? ''}</osmChange>`)); for (const g of gaps) fs.rmSync(path.join(days, String(5223 + g))); fs.writeFileSync(path.join(days, 'state.txt'), `sequenceNumber=${5223 + n}\ntimestamp=${new Date(Date.parse('2026-12-31') + n * 864e5).toISOString().slice(0, 10)}T00\\:00\\:00Z\n`); };
  upTo(0, []); await run(live, path.join(here, 'scripts/read-places.mts'), { ...env, KIDDU_NOW: '2026-12-31T16:00' });
  const was = family(); log.push(`31 Dec: ${await run(live, helper, { ...env, PUBLISH: '1' })}`);
  return { log, helper: async (e = {}) => { log.push(`   after the editor publishes: ${await run(live, helper, { ...env, ...e })}`); }, go: async (n: number, gaps: number[] = [], cwd = live) => { upTo(n, gaps); const now = `${new Date(Date.parse('2026-12-31') + n * 864e5).toISOString().slice(0, 10)}T06:52`; log.push(`${now}: ${await run(cwd, path.join(here, 'scripts/read-places.mts'), { ...env, KIDDU_NOW: now })}\n   ${await run(live, helper, env)}; family records unchanged: ${was === family()}; keys: ${[...new Set(fs.readdirSync(st).map((f) => decodeURIComponent(f).split(':')[0]))]}`); } };
}
const lib = extract.elements.find((e) => e.tags.name === LIB)!, tir = extract.elements.find((e) => e.tags.name === B)!;
const T = (t: Record<string, string>) => Object.entries(t).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('');
const pt = (v: number, lat: number, lon: number) => `<node id="777" version="${v}" changeset="5" lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}">${T(lib.tags)}</node>`, noLib = `<modify><way id="${lib.id}" version="90" changeset="5"><tag k="building" v="yes"/></way></modify>`, goneB = `<delete><way id="${tir.id}" version="90" changeset="6"/></delete>`;
const newCopy = (name: string, elements: unknown[]) => { const to = path.join(dir, name); fs.cpSync(live, to, { recursive: true, filter: (f) => !/node_modules|\.next/.test(f) }); fs.symlinkSync(path.join(live, 'node_modules'), path.join(to, 'node_modules')); fs.writeFileSync(path.join(to, 'data/osm-extract.json'), JSON.stringify({ ...extract, date: '2027-01-10', elements })); return to; };
const rest = extract.elements.filter((e) => e !== lib), there = { lat: lib.center.lat - 0.018, lon: lib.center.lon }, box = { minlat: there.lat - 1e-4, maxlat: there.lat + 1e-4, minlon: there.lon - 1e-4, maxlon: there.lon + 1e-4 };
const logs = await Promise.all([
  (async () => { const s = await start('A the library moves 2 km, one edit (round 16 M1)', { 3: `<modify>${pt(2, lib.center.lat - 0.018, lib.center.lon)}</modify>${noLib}` }); await s.go(5); await s.go(6); return s.log; })(),
  (async () => { const s = await start('B the library becomes a point, and the point is moved out of our area the same day', { 3: `<create>${pt(1, lib.center.lat, lib.center.lon)}</create><modify>${pt(2, 41.5, 2.14)}</modify>${noLib}` }); await s.go(6); return s.log; })(),
  (async () => { const s = await start('C the playground is closed to the public (access=private)', { 3: `<modify><way id="${tir.id}" version="90" changeset="6">${T({ ...tir.tags, access: 'private' })}</way></modify>` }); await s.go(6); return s.log; })(),
  (async () => { const s = await start('D a playground is removed on 2 Jan; on 6 Jan the file of 4 Jan cannot be read', { 2: goneB }); await s.go(6, [4]); await s.go(7); return s.log; })(),
  (async () => { const s = await start('E a new copy of the map has the library, same number, 2 km away (its corners were moved)', {}), to = newCopy('e', [...rest, { ...lib, center: there, bounds: box }]); await s.go(6); await s.go(12, [], to); return s.log; })(),
  (async () => { const s = await start('F the library becomes a point on 3 Jan; the point moves 2 km on 8 Jan; then a new copy of 10 Jan has the point there', { 3: `<create>${pt(1, lib.center.lat, lib.center.lon)}</create>${noLib}`, 8: `<modify>${pt(2, there.lat, there.lon)}</modify>` }), to = newCopy('f', [...rest, { type: 'node', id: 777, tags: lib.tags, center: there, bounds: box }]); await s.go(6); await s.go(12); await s.go(18, [], to); await s.helper({ PUBLISH: '1' }); return s.log; })(),
]);
console.log(logs.flat().join('\n')); fs.rmSync(dir, { recursive: true, force: true });
