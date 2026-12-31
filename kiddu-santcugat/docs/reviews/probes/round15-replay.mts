// Round 15: scripts/read-places.mts itself, on 6, 7 and 12 January 2027, with made-up change files and a local store.
// Every request is answered here and every other host is refused, so nothing live can be reached. Run from kiddu-santcugat/:
//   npx tsx --conditions=react-server docs/reviews/probes/round15-replay.mts <folder with the live version: git archive d3d274c, npm ci, npm run config>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
const live = path.resolve(process.argv[2]), here = process.cwd(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'round15-'));
const shim = path.join(dir, 'shim.mjs');
fs.writeFileSync(shim, `import fs from 'node:fs'; const D=process.env.DAYS;
globalThis.fetch=async(i)=>{const u=new URL(i instanceof Request?i.url:String(i)); if(!u.hostname.startsWith('osm-planet'))throw new Error('refused '+u.hostname);
const f=D+'/'+(u.pathname.endsWith('state.txt')?'state.txt':Number(u.pathname.split('/day/')[1].replace(/\\D/g,''))); return new Response(fs.existsSync(f)?fs.readFileSync(f):'<osmChange></osmChange>');};`);
const run = (cwd: string, script: string, env: Record<string, string>) => {
  const e: NodeJS.ProcessEnv = { ...process.env, KIDDU_TEST_HOOKS: '1', NODE_NO_WARNINGS: '1', NODE_OPTIONS: `--import file://${shim}`, ...env };
  delete e.KIDDU_BLOBS_SITE_ID; delete e.KIDDU_BLOBS_TOKEN;
  if (!e.KIDDU_STORE_DIR?.startsWith(dir)) throw new Error('not a local store');
  try { return execFileSync('npx', ['tsx', '--conditions=react-server', script], { cwd, env: e, encoding: 'utf8' }).trim(); } catch (x) { return `${(x as { stdout: string }).stdout.trim()} [exit 1]`; }
};
const extract = JSON.parse(fs.readFileSync(path.join(live, 'data/osm-extract.json'), 'utf8'));
const id = (name: string) => extract.elements.find((e: any) => e.tags.name === name && e.tags.leisure === 'playground').id;
const A = 'Plaça del Baixador', B = 'Tirolina del Parc Central';
const helper = path.join(dir, 'helper.mts');
fs.writeFileSync(helper, `const g=await import(process.cwd()+'/lib/gathering.ts'); if(process.env.PUBLISH) for(const d of await g.listDrafts('pending')) await g.publishDraft(d,'editor','2026-12-31T18:00');
const i=await g.listItems(); console.log(i.length+' places public; '+['${A}','${B}','Parc Nou de Prova'].map(t=>{const p=i.find(x=>x.title.ca===t);return t+': '+(p?'PUBLIC, checked '+p.lastChecked:'off');}).join('; '));`);
/** A store as on 31 December: read once, then published by an editor. */
function start(name: string, last: string, n: number, files: Record<number, string>, cwd = live) {
  const days = path.join(dir, `${name}-days`), st = path.join(dir, name); fs.mkdirSync(days); fs.mkdirSync(st);
  fs.writeFileSync(path.join(st, `${encodeURIComponent('osmcopy:sant-cugat')}.json`), JSON.stringify({ ...extract, date: '2026-12-30' }));
  const state = (seq: number, day: string) => fs.writeFileSync(path.join(days, 'state.txt'), `sequenceNumber=${seq}\ntimestamp=${day}T00\\:00\\:00Z\n`);
  const env = { KIDDU_STORE_DIR: st, DAYS: days };
  const gz = (seq: number, body: string) => fs.writeFileSync(path.join(days, String(seq)), gzipSync(`<osmChange version="0.6">${body}</osmChange>`));
  for (let i = 5222; i <= n; i++) gz(i, '');
  state(5223, '2026-12-31'); run(live, path.join(here, 'scripts/read-places.mts'), { ...env, KIDDU_NOW: '2026-12-31T16:00' });
  console.log(`\n== ${name}\n31 Dec: ${run(live, helper, { ...env, PUBLISH: '1' })}`);
  state(n, last); for (const [k, body] of Object.entries(files)) gz(Number(k), body);
  return (now: string) => console.log(`${now}: ${run(cwd, path.join(here, 'scripts/read-places.mts'), { ...env, KIDDU_NOW: `${now}T06:52` })}\n   ${run(live, helper, env)}`);
}
const gone = (type: string, n: number) => `<delete><${type} id="${n}" version="900" changeset="2"/></delete>`;
start('M1 drawn again, then removed in the same week; and one only removed', '2027-01-06', 5229, {
  5224: `${gone('way', id(A))}<create><relation id="999001" version="1" changeset="2"><member type="way" ref="${id(A)}" role="outer"/><tag k="leisure" v="playground"/><tag k="name" v="${A}"/></relation></create>`,
  5226: gone('relation', 999001), 5227: gone('way', id(B)) })('2027-01-06');
const mass = start('m2 most places missing at once', '2027-01-06', 5229, { 5225: extract.elements.filter((e: any) => e.tags.leisure === 'playground').slice(0, 44).map((e: any) => gone(e.type, e.id)).join('') });
mass('2027-01-06'); mass('2027-01-07');
const next = path.join(dir, 'live-new'); fs.cpSync(live, next, { recursive: true, filter: (f) => !/node_modules|\.next/.test(f) }); fs.symlinkSync(fs.realpathSync(path.join(live, 'node_modules')), path.join(next, 'node_modules'));
fs.writeFileSync(path.join(next, 'data/osm-extract.json'), JSON.stringify({ ...extract, date: '2026-12-30', elements: [...extract.elements, { type: 'way', id: 424242, tags: { leisure: 'playground', name: 'Parc Nou de Prova' }, center: { lat: 41.45, lon: 2.05 }, bounds: { minlat: 41.449, maxlat: 41.451, minlon: 2.049, maxlon: 2.051 } }] }));
start('m1 a new copy of the map (30 December) is deployed after the refresh of 31 December', '2027-01-12', 5235, {}, next)('2027-01-12');
fs.rmSync(dir, { recursive: true, force: true });
