// Round 16: scripts/read-places.mts itself with the live version's pipeline, made-up change files and a local store. Every other host is refused.
//   npx tsx --conditions=react-server docs/reviews/probes/round16-replay.mts <folder with the live version: git archive d3d274c, npm ci, npm run config>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
const live = path.resolve(process.argv[2]), here = process.cwd(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'round16-')), shim = path.join(dir, 'shim.mjs');
fs.writeFileSync(shim, `import fs from 'node:fs'; const D=process.env.DAYS;
globalThis.fetch=async(i)=>{const u=new URL(i instanceof Request?i.url:String(i)); if(!u.hostname.startsWith('osm-planet'))throw new Error('refused '+u.hostname);
const f=D+'/'+(u.pathname.endsWith('state.txt')?'state.txt':Number(u.pathname.split('/day/')[1].replace(/\\D/g,''))); return fs.existsSync(f)?new Response(fs.readFileSync(f)):new Response(null,{status:404});};`);
const run = (cwd: string, script: string, env: Record<string, string>) => {
  const e: NodeJS.ProcessEnv = { ...process.env, KIDDU_TEST_HOOKS: '1', NODE_NO_WARNINGS: '1', NODE_OPTIONS: `--import file://${shim}`, ...env };
  delete e.KIDDU_BLOBS_SITE_ID; delete e.KIDDU_BLOBS_TOKEN;
  if (!e.KIDDU_STORE_DIR?.startsWith(dir)) throw new Error('not a local store');
  try { return execFileSync(path.join(here, 'node_modules/.bin/tsx'), ['--conditions=react-server', script], { cwd, env: e, encoding: 'utf8' }).trim(); } catch (x) { return `${(x as { stdout: string }).stdout.trim()} [exit 1]`; }
};
type E = { type: string; id: number; tags: Record<string, string>; center: { lat: number; lon: number } };
const extract = JSON.parse(fs.readFileSync(path.join(live, 'data/osm-extract.json'), 'utf8')) as { elements: E[] };
const helper = path.join(dir, 'helper.mts'), LIB = 'Biblioteca Central Gabriel Ferrater', B = 'Tirolina del Parc Central';
fs.writeFileSync(helper, `const g=await import(process.cwd()+'/lib/gathering.ts'); if(process.env.PUBLISH) for(const d of await g.listDrafts('pending')) await g.publishDraft(d,'editor','2026-12-31T18:00');
const i=await g.listItems(); console.log(i.length+' public; '+${JSON.stringify([LIB, B])}.map(t=>{const p=i.find(x=>x.title.ca===t);return t+': '+(p?'PUBLIC at '+p.lat+','+p.lng+' hours '+JSON.stringify(p.openingHours)+' checked '+p.lastChecked:'off');}).join('; '));`);
function start(name: string, files: Record<number, string>) {
  const days = path.join(dir, `${name}-days`), st = path.join(dir, name); fs.mkdirSync(days); fs.mkdirSync(st);
  const put = (k: string, v: unknown) => fs.writeFileSync(path.join(st, `${encodeURIComponent(k)}.json`), JSON.stringify(v)); // made-up family records and the copy as 357ac97 wrote it (no "from")
  for (const k of ['party:x1', 'partyans:x1:a', 'partyq:x1:q', 'plan:p1']) put(k, { made: 'up', k });
  put('osmcopy:sant-cugat', { ...extract, date: '2026-12-30' });
  const env = { KIDDU_STORE_DIR: st, DAYS: days }, family = () => createHash('sha256').update(fs.readdirSync(st).filter((f) => /^(party|plan)/.test(f)).sort().map((f) => f + fs.readFileSync(path.join(st, f))).join()).digest('hex').slice(0, 12);
  const upTo = (n: number) => { for (let i = 5180; i <= 5223 + n; i++) fs.writeFileSync(path.join(days, String(i)), gzipSync(`<osmChange version="0.6">${files[i - 5223] ?? ''}</osmChange>`)); fs.writeFileSync(path.join(days, 'state.txt'), `sequenceNumber=${5223 + n}\ntimestamp=${new Date(Date.parse('2026-12-31') + n * 864e5).toISOString().slice(0, 10)}T00\\:00\\:00Z\n`); };
  upTo(0); run(live, path.join(here, 'scripts/read-places.mts'), { ...env, KIDDU_NOW: '2026-12-31T16:00' });
  const was = family(); console.log(`\n== ${name}\n31 Dec: ${run(live, helper, { ...env, PUBLISH: '1' })}`);
  return (n: number, cwd = live) => { upTo(n); const now = `${new Date(Date.parse('2026-12-31') + n * 864e5).toISOString().slice(0, 10)}T06:52`; console.log(`${now}: ${run(cwd, path.join(here, 'scripts/read-places.mts'), { ...env, KIDDU_NOW: now })}\n   ${run(live, helper, env)}; family records unchanged: ${was === family()}; keys: ${[...new Set(fs.readdirSync(st).map((f) => decodeURIComponent(f).split(':')[0]))]}`); };
}
const lib = extract.elements.find((e) => e.tags.name === LIB)!, tir = extract.elements.find((e) => e.tags.name === B)!;
const T = (t: Record<string, string>) => Object.entries(t).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('');
const moved = start('A library moves: the old building loses the tag, a building 2 km away gets it, one edit', { 3: `<modify><way id="${lib.id}" version="90" changeset="5"><tag k="building" v="yes"/></way><way id="888" version="4" changeset="5"><nd ref="1"/>${T(lib.tags)}<tag k="addr:street" v="Carrer Nou"/></way></modify>`, 4: `<delete><way id="${tir.id}" version="90" changeset="6"/></delete>` });
moved(5); moved(6);
start('B library changes its opening hours', { 3: `<modify><way id="${lib.id}" version="90" changeset="5">${T({ ...lib.tags, opening_hours: 'Mo-Fr 16:00-20:00' })}</way></modify>` })(6);
const c = start('C removed on 2 Jan, restored on 8 Jan, then a copy made of 5 Jan is deployed', { 2: `<delete><way id="${tir.id}" version="90" changeset="6"/></delete>`, 8: `<modify><way id="${tir.id}" version="91" changeset="7">${T(tir.tags)}</way></modify>` });
c(6); c(12); const next = path.join(dir, 'next'); fs.cpSync(live, next, { recursive: true, filter: (f) => !/node_modules|\.next/.test(f) }); fs.symlinkSync(path.join(here, 'node_modules'), path.join(next, 'node_modules'));
fs.writeFileSync(path.join(next, 'data/osm-extract.json'), JSON.stringify({ ...extract, date: '2027-01-05', elements: extract.elements.filter((e) => e !== tir) })); c(18, next);
fs.rmSync(dir, { recursive: true, force: true });
