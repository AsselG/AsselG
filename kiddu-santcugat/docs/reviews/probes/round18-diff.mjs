// Round 18, D1: the same random visits to two built versions, each with its own local store; every answer, page and stored document must be the same.
// After half of the steps the stores change places: each version goes on with what the other one wrote (the deploy, and going back).
// Local only. node docs/reviews/probes/round18-diff.mjs <old app folder, built> <new app folder, built> <empty folder> [seed] [steps]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const [, , OLD, NEW, DIR, SEED = '1', STEPS = '260'] = process.argv.map((x, i) => (i > 1 && i < 5 ? path.resolve(x) : x)), KEY = 'local-probe-key', base0 = 3300 + (Number(SEED) % 100) * 4;
for (const k of ['KIDDU_BLOBS_SITE_ID', 'KIDDU_BLOBS_TOKEN', 'NETLIFY_BLOBS_CONTEXT']) delete process.env[k];
fs.mkdirSync(DIR, { recursive: true });
// Random numbers give a list of keys a random order in both versions; here keys come in the order they were made, so pages can be compared.
fs.writeFileSync(`${DIR}/shim.cjs`, `const f=require('fs/promises'),s=require('fs'),p=require('path');const O=()=>process.env.KIDDU_STORE_DIR+'.order';const rd=()=>{try{return s.readFileSync(O(),'utf8').split('\\n')}catch{return []}};
const rn=f.rename;f.rename=async(a,b)=>{await rn(a,b);const n=p.basename(b).replace('.bin','');if(!rd().includes(n))s.appendFileSync(O(),n+'\\n')};
const ls=f.readdir;f.readdir=async(d,...x)=>{const l=await ls(d,...x);if(typeof l[0]!=='string')return l;const o=new Map(rd().map((n,i)=>[n,i]));const at=n=>o.get(n.replace('.bin',''))??1e9;return l.sort((a,b)=>at(a)-at(b))};`);
let seed = Number(SEED) * 7919 + 13; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = (l) => l[Math.floor(rnd() * l.length)], maybe = (p) => rnd() < p;
const start = async (cwd, store, port) => {
  const srv = spawn('node', [path.join(cwd, 'node_modules/next/dist/bin/next'), 'start', '-p', String(port)], { cwd, detached: true, stdio: 'ignore', env: { ...process.env, NODE_OPTIONS: `--require ${path.resolve(DIR)}/shim.cjs`, KIDDU_STORE_DIR: path.resolve(store), KIDDU_TEST_HOOKS: '1', KIDDU_ADMIN_KEY: KEY, CATALOGUE_PATH: 'tests/fixtures/catalogue.json', CASALS_PATH: 'tests/fixtures/casals.json', KIDDU_PLACES_PATH: 'tests/fixtures/places.json', KIDDU_SITE_OVERRIDES: JSON.stringify({ profile: { max_friends: 3 }, parties: { max_notes_per_child: 4 }, plans: { max_rsvps_per_plan: 5 } }) } });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/api/health`)).status) break; } catch { await new Promise((r) => setTimeout(r, 150)); } }
  return { port, store, stop: () => { try { process.kill(-srv.pid); } catch { /* gone */ } } };
};
const sides = [{ name: 'old' }, { name: 'new' }]; // each keeps its own cookies and identifiers through the swap
for (const s of sides) Object.assign(s, { jars: {}, ids: new Set(), pairs: new Map() });
const problems = [], kinds = {}, statuses = {}; let secrets = [], shownToHost = new Set(), n = 0, compared = 0, leaksChecked = 0;
const call = async (s, phone, method, url, form) => {
  const jar = (s.jars[phone] ??= {}), body = form && new FormData(); for (const [k, v] of form ?? []) body.append(k, v);
  const cookie = Object.entries({ ...jar, kiddu_now: clock, kiddu_weather: 'dry' }).map(([k, v]) => `${k}=${v}`).join('; ');
  const r = await fetch(`http://localhost:${s.srv.port}${url}`, { method, body, redirect: 'manual', headers: { cookie, 'x-forwarded-host': 'probe.test', 'user-agent': 'WhatsApp/2.23.20' } });
  for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c); if (!v) delete jar[k]; else jar[k] = v; for (const x of [...v.split('.'), k.replace(/^kiddu_(host|party|o)_/, '')]) if (x.length > 5) s.ids.add(x); }
  const raw = Buffer.from(await r.arrayBuffer()), loc = r.headers.get('location')?.replace(/^https?:\/\/[^/]+/, '');
  return { status: r.status, loc, type: r.headers.get('content-type'), cookies: r.headers.getSetCookie().map((c) => c.replace(/=[^;]*/, '').replace(/Expires=[^;]*/, '')), raw: raw.toString('utf8') };
};
let clock = '2026-11-11T10:00';
const docs = (s) => Object.fromEntries(fs.readdirSync(s.srv.store).filter((f) => f.endsWith('.json')).map((f) => [decodeURIComponent(f.slice(0, -5)), JSON.parse(fs.readFileSync(`${s.srv.store}/${f}`, 'utf8'))]));
const learn = (s) => { const walk = (v, k) => { if (typeof v === 'string') { if (/^[\w-]{6,90}$/.test(v) && /id$|ids$|token|secret|hash|^o$/i.test(k)) s.ids.add(v); } else if (Array.isArray(v)) v.forEach((x) => walk(x, k)); else if (v) for (const [kk, x] of Object.entries(v)) { if (/^[\w-]{8,}$/.test(kk) && !/^[a-zA-Z]+$/.test(kk)) s.ids.add(kk); walk(x, kk); } }; const d = docs(s); for (const [k, v] of Object.entries(d)) { for (const x of k.split(':').slice(1)) s.ids.add(x); walk(v, typeof v === 'string' ? 'id' : ''); } return d; };
const clean = (t) => t.replace(/%2F/g, '/').replace(/qa-(?=[\w-]{8}")/g, 'qa ').replace('UID:party-', 'UID ').replace(/kiddu_(host|party|o)_/g, 'kiddu $1 ').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/localhost:\d+/g, 'H').replace(/\/_next\/[^"' )]+/g, 'N').replace(/\d{4}-\d\d-\d\dT[\d:]+\.\d+Z/g, 'ISO').replace(/DTSTAMP:\w+/g, 'STAMP').replace(/\b1[789]\d{11}\b/g, 'MS');
const parts = (t) => clean(t).split(/([\w-]{6,})/);
/** The same text, when every identifier of one side always stands for the same identifier of the other. */
const same = (a, b) => { const [x, y] = [parts(a), parts(b)], [A, B] = sides; if (x.length !== y.length) return `different length: ${clean(a).length} / ${clean(b).length}: ${firstDiff(clean(a), clean(b))}`;
  for (let i = 0; i < x.length; i++) { if (x[i] === y[i] && !A.ids.has(x[i])) continue; if (!A.ids.has(x[i]) || !B.ids.has(y[i])) return `${x.slice(Math.max(0, i - 4), i + 2).join('')} <> ${y.slice(Math.max(0, i - 4), i + 2).join('')}`; if ((A.pairs.get(x[i]) ?? y[i]) !== y[i] || (B.pairs.get(y[i]) ?? x[i]) !== x[i]) return `another identifier: ${x[i]} ${y[i]}`; A.pairs.set(x[i], y[i]); B.pairs.set(y[i], x[i]); } return null; };
const firstDiff = (a, b) => { let i = 0; while (a[i] === b[i] && i < a.length) i++; return `${a.slice(Math.max(0, i - 60), i + 120)} <> ${b.slice(Math.max(0, i - 60), i + 120)}`; };
const say = (what, x) => { problems.push(`step ${n} ${what}: ${x}`); };
// What exists, by number; each side has its own identifiers.
const parties = [], plans = [], groups = [], phones = ['a', 'b', 'c', 'd', 'e', 'f'], NAMES = ['Ona', 'ONA', 'Pau', ' José  ', 'JOSÉ', 'Ünal', 'Martina', 'Leo', 'Anna-Maria', "D'Arc", '<b>x</b>', '', 'Ona2', 'Zoe', 'Iu', '12'];
const MENU = ['Pizza', 'Hot dog', 'Macarrons']; const word = () => Array.from({ length: 7 }, () => pick([...'bcdfgklmnprst'])).join('');
const secret = () => { const w = `Zq${word()}`; secrets.push(w); return w; };
async function step(label, phone, method, url, form) {
  kinds[label] = (kinds[label] ?? 0) + 1;
  const out = await Promise.all(sides.map((s) => call(s, phone, method, typeof url === 'function' ? url(s) : url, form && (typeof form === 'function' ? form(s) : form))));
  const d = sides.map(learn), [a, b] = out; compared++; statuses[`${label} ${a.status}`] = (statuses[`${label} ${a.status}`] ?? 0) + 1;
  if (a.status >= 500 || b.status >= 500) say(`${label} ${phone}`, `status ${a.status}/${b.status}`);
  const w = same(`${a.status} ${a.type} ${a.loc ?? ''} ${a.cookies.join()}`, `${b.status} ${b.type} ${b.loc ?? ''} ${b.cookies.join()}`) ?? same(a.raw, b.raw); if (w) say(`${label} ${phone}`, w.slice(0, 700));
  // No page a guest can open, no address and no file carries a note or a parent's name, the page data (scripts) included.
  if (!/^(host|editor)/.test(label) && !/admin/.test(out.map((o) => o.loc).join())) for (const o of out) { leaksChecked++; for (const v of secrets) if ((o.raw + (o.loc ?? '')).includes(v)) say('LEAK', `${label}: ${v}`); }
  if (label === 'host page' && a.status === 200) for (const v of secrets) if (a.raw.includes(v)) shownToHost.add(v);
  const order = (o) => Object.entries(o).map(([k, v]) => `${k} = ${JSON.stringify(v)}`);
  if (method === 'POST') { const [x, y] = d.map(order); const key = (s, o, i) => fs.readFileSync(`${s.srv.store}.order`, 'utf8').split('\n').map(decodeURIComponent).map((k) => k.replace('.json', '')).filter((k) => k in o).map((k) => `${k} = ${JSON.stringify(o[k])}`); const q = same(key(sides[0], d[0]).join('\n'), key(sides[1], d[1]).join('\n')); if (q) say(`${label} ${phone} STORE`, q.slice(0, 700)); if (x.length !== y.length) say(label, 'number of documents'); }
  return out;
}
const partyForm = (extra = {}) => Object.entries({ lang: pick(['ca', 'es', 'en']), honoree: pick(NAMES), date: pick(['2026-11-20', '2026-11-12', '2026-11-30', '2026-13-40']), time: pick(['17:00', '11:30', '25:00']), end: pick(['', '19:30']), venue: pick(['Parc de prova', 'Casa', '']), address: pick(['', 'Carrer Major 1']), age: pick(['6', '', '99']), hostName: pick(['Berta', '']), message: pick(['', 'Hola\n\nvine <i>']), rsvpBy: pick(['', '2026-11-15']), menu: pick([MENU.join(', '), '', 'Pizza, pizza']), children: pick(['Ona\nPau, Leo', 'José, Martina', '', 'Zoe, zoe, Iu']), ...extra });
const ok = { honoree: 'Berta', date: '2026-11-20', time: '17:00', venue: 'Parc de prova' };
const api = (p) => (s) => `/api/party/${p[s.name]}`;
const guests = (s, p) => { const d = docs(s), id = p[s.name]; const inv = d[`party:${id}`]?.invited ?? []; const own = fs.readFileSync(`${s.srv.store}.order`, 'utf8').split('\n').map((x) => decodeURIComponent(x).replace('.json', '')).filter((k) => k.startsWith(`partyans:${id}:`) && d[k]?.addedByGuest).map((k) => d[k]); return [...inv, ...own]; };
async function one() {
  const ph = pick(phones), x = rnd(), lang = pick(['ca', 'es', 'en']), p = parties.length && pick(parties.slice(-4)), i = Math.floor(rnd() * 9), j = Math.floor(rnd() * 9);
  const gid = (s) => { const l = guests(s, p); return l[i % Math.max(1, l.length)]?.id ?? 'nobody00'; };
  if (!parties.length || x < 0.05) { const out = await step('new party', ph, 'POST', '/api/party', partyForm(maybe(0.8) ? ok : {})); const ids = out.map((o) => /party\/([\w-]+)\/host/.exec(o.loc ?? '')?.[1]); if (ids[0] && ids[1]) { parties.push({ old: ids[0], new: ids[1], host: ph }); await step('host page', ph, 'GET', (s) => `/${lang}/party/${s.name === 'old' ? ids[0] : ids[1]}/host?new=1`); } return; }
  if (x < 0.07) { const out = await step('editor party', 'ed', 'POST', '/api/admin/party', partyForm(maybe(0.8) ? { ...ok, menu: 'Pizza, Hot dog' } : {})); const ids = out.map((o) => /parties\/([\w-]+)/.exec(o.loc ?? '')?.[1]); if (ids[0] && ids[1]) parties.push({ old: ids[0], new: ids[1], host: 'ed' }); return; }
  if (x < 0.34) {
    const status = pick(['yes', 'yes', 'yes', 'no', '']), sib = Array.from({ length: pick([0, 0, 1, 2, 3, 4]) }, () => [pick(NAMES), pick([...MENU, ''])]), f = [['lang', lang], ['status', status], ['food', pick([...MENU, 'Pizza', 'Pizza', 'Caviar'])], ['newChild', pick(NAMES)], ['adults', pick(['', '2', '9', 'x'])], ['parent', maybe(0.5) ? secret() : ''], ['note', maybe(0.6) ? `${secret()} nuts` : pick(['', '   '])], ...sib.flatMap(([a, b]) => [['sibName', a], ['sibFood', b]]), ...(maybe(0.3) ? [['clearNote', '1']] : []), ...(maybe(0.5) ? [['seenSib', pick(NAMES)], ['seenSib', pick(NAMES)]] : [])], isNew = maybe(0.35), sees = maybe(0.6), odd = maybe(0.04);
    const form = (s) => [...f, ['guest', odd ? '../x' : isNew ? 'new' : gid(s)], ['seenFor', sees ? gid(s) : '']];
    const out = await step('answer', ph, 'POST', (s) => `${api(p)(s)}/answer`, form);
    if (maybe(0.15)) await step('answer twice', ph, 'POST', (s) => `${api(p)(s)}/answer`, form);
    const loc = out.map((o) => o.loc?.split('#')[0]); if (loc[0] && loc[1]) await step('after the answer', ph, 'GET', (s) => loc[s.name === 'old' ? 0 : 1]); return;
  }
  if (x < 0.44) { const q = pick(['', '', `?ok=${pick(['yes', 'no'])}&t=MS`, '?err=food', '?err=many', '?err=toString', '?note=kept&ok=yes', '?asked=1', '?qerr=full', 'G', 'G']); const w = pick([...phones, 'stranger']), out = await step('party page', w, 'GET', (s) => `/${lang}/party/${p[s.name]}${q === 'G' ? `?g=${gid(s)}` : q.replace('MS', Date.now())}`);
    return; }
  if (x < 0.47) { await step('question', ph, 'POST', (s) => `${api(p)(s)}/ask`, [['lang', lang], ['question', pick(['', 'Hi ha aparcament?', '<script>1</script>'])], ['name', pick(NAMES)]]); return; }
  if (x < 0.5) { await step(pick(['ics', 'ics']), ph, 'GET', (s) => `${api(p)(s)}/ics?lang=${lang}`); return; }
  if (x < 0.64) {
    const who = maybe(0.85) ? p.host : pick([...phones, 'stranger']), a = pick(['update', 'update', 'addGuests', 'removeGuest', 'postUpdate', 'deleteUpdate', 'answerQuestion', 'answerQuestion', 'deleteQuestion', 'setImage', 'removeImage', 'delete', 'nothing']), text = pick(['Porteu mitjons', '', 'a\n\n\nb']);
    if (a === 'delete' && maybe(0.6)) return;
    const det = partyForm(maybe(0.7) ? { ...ok, time: pick(['17:00', '18:00']), venue: pick(['Parc de prova', 'Casa']) } : {}), png = new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')], 'x.png', { type: 'image/png' });
    const f = (s) => { const d = docs(s), id = p[s.name], qs = Object.keys(d).filter((k) => k.startsWith(`partyq:${id}:`)).sort((u, v) => fs.readFileSync(`${s.srv.store}.order`, 'utf8').indexOf(encodeURIComponent(u)) - fs.readFileSync(`${s.srv.store}.order`, 'utf8').indexOf(encodeURIComponent(v))), ups = d[`party:${id}`]?.updates ?? []; return [...det, ['action', a], ['guest', gid(s)], ['text', text], ['children', ''], ['answer', text], ['question', qs[j % Math.max(1, qs.length)]?.split(':')[2] ?? 'none'], ['update', ups[j % Math.max(1, ups.length)]?.id ?? 'none'], ...(a === 'setImage' ? [['image', png]] : [])].filter(([k], at, l) => k !== 'children' || at < det.length || l.length < 0); };
    await step(`host ${a}`, who, 'POST', (s) => `${api(p)(s)}/host`, f); if (maybe(0.5)) await step('host page', who, 'GET', (s) => `/${lang}/party/${p[s.name]}/host`);
    if (a === 'setImage') { const im = (s) => docs(s)[`party:${p[s.name]}`]?.image?.id ?? 'none'; await step('picture', 'stranger', 'GET', (s) => `${api(p)(s)}/image/${im(s)}`); } return;
  }
  const fam = (s, who) => { const c = s.jars[who]?.kiddu_p; return c ? docs(s)[`profile:${c.split('.')[0]}`] : null; }, other = pick(phones);
  if (x < 0.69) { await step('profile', ph, 'POST', maybe(0.6) ? '/api/profile' : '/api/profile/update', [['lang', lang], ['firstName', pick(NAMES)], ['ages', pick(['3, 6', '', '99 a'])], ['interests', 'fun'], ['interests', 'x'], ['languages', 'ca']]); return; }
  if (x < 0.77) { const a = pick(['invite', 'invite', 'request', 'accept', 'decline', 'remove']); const nm = pick(NAMES); await step(`connect ${a}`, ph, 'POST', '/api/connect', (s) => [['lang', lang], ['action', a], ['firstName', nm], ['token', fam(s, other)?.inviteToken ?? 'none'], ['id', fam(s, other)?.id ?? 'none'], ['back', 'class']]); return; }
  if (x < 0.8) { if (groups.length < 3) { const out = await step('new class', 'ed', 'POST', '/api/groups', [['lang', 'ca'], ['name', `P5 ${groups.length}`]]); const ids = out.map((o) => /created=([\w-]+)/.exec(o.loc ?? '')?.[1]); if (ids[0]) groups.push({ old: ids[0], new: ids[1] }); return; } }
  const g = groups.length && pick(groups), inv = (s) => docs(s)[`group:${g[s.name]}`]?.inviteToken ?? 'none';
  if (x < 0.84 && g) { const nm = pick(NAMES); await step('join', ph, 'POST', '/api/join', (s) => [['lang', lang], ['invite', inv(s)], ['firstName', nm]]); return; }
  if (x < 0.85 && g) { await step('leave', ph, 'POST', '/api/leave', (s) => [['lang', lang], ['groupId', g[s.name]]]); return; }
  if (x < 0.89) { const det = [['lang', lang], ['item', pick(['p-park', 'p-trampoline', 'other', 'other', 'none'])], ['placeName', pick(['Casa nostra', ''])], ['address', 'Carrer Major 1'], ['date', pick(['2026-11-14', '2026-11-12', '2026-11-01'])], ['time', pick(['17:00', ''])], ['audience', pick(['link', 'friends', 'group', 'selected', 'class'])], ['name', pick(NAMES)], ['note', 'porteu aigua']], grp = maybe(0.5); const out = await step('new plan', ph, 'POST', '/api/plans', (s) => [...det, ['group', g && grp ? g[s.name] : ''], ['invited', fam(s, other)?.id ?? 'none']]); const ids = out.map((o) => /\/p\/([\w-]+)/.exec(o.loc ?? '')?.[1]); if (ids[0]) plans.push({ old: ids[0], new: ids[1] }); return; }
  const pl = plans.length && pick(plans.slice(-5));
  if (x < 0.92 && pl) { const st = pick(['going', 'maybe', 'no']), nm = pick(NAMES); await step('plan answer', ph, 'POST', (s) => `/api/plans/${pl[s.name]}/rsvp`, [['lang', lang], ['status', st], ['name', nm]]); await step('plan page', pick([...phones, 'stranger']), 'GET', (s) => `/${lang}/p/${pl[s.name]}`); return; }
  if (x < 0.925 && pl) { await step('plan cancel', ph, 'POST', (s) => `/api/plans/${pl[s.name]}/cancel`, (s) => [['lang', lang], ['o', s.jars[ph]?.[`kiddu_o_${pl[s.name]}`] ?? 'none']]); return; }
  if (x < 0.945) { await step('casals', ph, 'POST', '/api/casals', [['lang', lang], ['action', pick(['add', 'add', 'registered', 'remove', 'share'])], ['value', pick(['on', 'off'])], ['casalId', pick(['c-forest', 'c-sports', 'c-art', 'x'])], ['turn', pick(['2027-06-28', '2027-07-05', 'x'])]]); return; }
  if (x < 0.952) { await step('recovery', ph, 'POST', '/api/profile/recovery', [['lang', lang]]); return; }
  if (x < 0.96) { await step('delete family', ph, 'POST', '/api/profile/delete', [['lang', lang], ['confirm', pick(['yes', ''])]]); return; }
  if (x < 0.965) { const was = clock; clock = pick(['2026-11-27T10:00', '2026-12-08T10:00', '2026-11-18T10:00']); await step('cleanup', 'ed', 'POST', '/api/cleanup', []); clock = was; return; }
  await step('page', pick([...phones, 'ed', 'stranger']), 'GET', (s) => `/${lang}${pageFor(s)}`); 
}
let pageFor = () => '';
const PAGES = ['', '/me', '/class', '/casals', '/casals?view=map', '/casals/plan', '/plan/new', '/plan/new?item=p-park', '/item/p-park', '/create/birthday', '/privacy', '/admin', '/admin/parties', '/admin/queue', '/admin/items', '/?when=weekend', '/?age=6', '/?q=parc'];
try {
  for (const s of sides) s.srv = await start(s.name === 'old' ? OLD : NEW, `${DIR}/${s.name}`, base0 + sides.indexOf(s)), fs.mkdirSync(s.srv.store, { recursive: true }), fs.writeFileSync(`${s.srv.store}.order`, '');
  await step('login', 'ed', 'POST', '/api/admin/login', [['lang', 'ca'], ['key', KEY]]);
  const half = Number(STEPS) / 2;
  for (n = 1; n <= Number(STEPS); n++) {
    if (n === half) { sides.forEach((s) => s.srv.stop()); await new Promise((r) => setTimeout(r, 800)); // the same family data, now read and written by the other version
      sides[0].srv = await start(NEW, `${DIR}/old`, base0 + 2); sides[1].srv = await start(OLD, `${DIR}/new`, base0 + 3); }
    const page = pick(PAGES); pageFor = () => page; await one();
  }
  for (const u of PAGES) await step('page', pick(['a', 'ed']), 'GET', `/ca${u}`);
} catch (e) { problems.push(`STOPPED at ${n}: ${e.stack}`); } finally { sides.forEach((s) => s.srv?.stop()); }
console.log(JSON.stringify({ seed: SEED, steps: n - 1, compared, leaksChecked, secrets: secrets.length, secretsTheHostSaw: shownToHost.size, parties: parties.length, plans: plans.length, differences: problems.length, statuses: process.env.VERBOSE ? statuses : undefined }, null, 1)); for (const p of problems.slice(0, Number(process.env.SHOW ?? 6))) console.log('-', p);
process.exit(problems.length ? 1 : 0);
