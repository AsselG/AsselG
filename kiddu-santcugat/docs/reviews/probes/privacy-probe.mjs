// Privacy and data-loss probes against a LOCAL server only (refuses any other host).
// Start: KIDDU_STORE_DIR=<tmp> KIDDU_ADMIN_KEY=<any> npx next start -p 3200   (after `npm run build`)
// Run:   node docs/reviews/probes/privacy-probe.mjs [http://localhost:3200]
const BASE = process.argv[2] ?? 'http://localhost:3200';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error('local servers only'); process.exit(2); }

const SECRET_NOTE = 'NUTSECRETXYZ', SECRET_PARENT = 'Alicesecretname';
let fails = 0;
const log = (ok, what, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`); };

class Phone {
  constructor(name) { this.name = name; this.jar = new Map(); }
  cookieHeader() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '); }
  take(res) { for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.jar.set(kv.slice(0, i), kv.slice(i + 1)); } }
  async req(path, init = {}) {
    const res = await fetch(BASE + path, { ...init, redirect: 'manual', headers: { ...(init.headers ?? {}), cookie: this.cookieHeader() } });
    this.take(res);
    const body = await res.text();
    return { status: res.status, location: res.headers.get('location') ?? '', body, headers: [...res.headers].map(([k, v]) => `${k}: ${v}`).join('\n') };
  }
  get(path) { return this.req(path); }
  post(path, fields) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) fd.append(k, x);
    return this.req(path, { method: 'POST', body: fd });
  }
}
const leaks = (r) => [SECRET_NOTE, SECRET_PARENT, SECRET_PARENT.toLowerCase()].filter((s) => (r.body + r.headers + r.location).includes(s));
const pathOf = (loc) => { const u = new URL(loc, BASE); return u.pathname + u.search; };
const ids = (html) => [...html.matchAll(/<option value="([\w-]+)">([^<]+)<\/option>/g)].filter((m) => m[1] !== 'new').map((m) => ({ id: m[1], child: m[2] }));

async function makeParty(host, children) {
  const r = await host.post('/api/party', { lang: 'en', honoree: 'Laia', date: '2099-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nHot dog', children });
  const m = /\/party\/([\w-]+)\/host/.exec(r.location);
  if (!m) throw new Error(`party not created: ${r.status} ${r.location}`);
  return m[1];
}
const answer = (phone, pid, f) => phone.post(`/api/party/${pid}/answer`, { lang: 'en', status: 'yes', food: 'Pizza', adults: '1', parent: '', note: '', ...f });
async function hostRow(host, pid, child) {
  const r = await host.get(`/en/party/${pid}/host`);
  const i = r.body.indexOf(`data-child="${child}"`);
  return i < 0 ? null : r.body.slice(i, r.body.indexOf('</tr>', i)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

const host = new Phone('host');
const pid = await makeParty(host, 'Pau\nJosé\nMaria');
const page = `/en/party/${pid}`;
let guests = ids((await host.get(page)).body);
const pau = guests.find((g) => g.child === 'Pau').id;

// Family A answers with the private note and parent name.
const famA = new Phone('famA');
await answer(famA, pid, { guest: pau, parent: SECRET_PARENT, note: `${SECRET_NOTE} peanuts` });
log((await hostRow(host, pid, 'Pau'))?.includes(SECRET_NOTE), 'host sees family A note');
log(leaks(await famA.get(page)).length === 0, 'family A own phone: note/parent not echoed (by design since 0d72b38)');

console.log('\n== Q1: can someone with only the link learn the note or parent name? ==');
const atk = new Phone('attacker');
const checks = [];
const check = async (what, r) => { const l = leaks(r); checks.push(l.length === 0); log(l.length === 0, what, l.length ? `LEAK ${l.join(',')}` : `${r.status}`); };
await check('plain page', await atk.get(page));
await check('?g=<pau>', await atk.get(`${page}?g=${pau}`));
await check('?g=<pau>&ok=yes', await atk.get(`${page}?g=${pau}&ok=yes`));
await check('?g=<pau>&err=food', await atk.get(`${page}?g=${pau}&err=food`));
atk.jar.set(`kiddu_party_${pid}`, pau); await check('unsigned cookie = guest id', await atk.get(page));
atk.jar.set(`kiddu_party_${pid}`, `${pau}.${'A'.repeat(43)}`); await check('forged signature', await atk.get(`${page}?g=${pau}`));
// A valid cookie from another party, replayed on this one.
const other = await makeParty(new Phone('host2'), 'Pau');
const otherPau = ids((await host.get(`/en/party/${other}`)).body)[0].id;
const p2 = new Phone('p2'); await answer(p2, other, { guest: otherPau });
const otherVal = p2.jar.get(`kiddu_party_${other}`);
atk.jar.set(`kiddu_party_${pid}`, otherVal); await check('signed cookie from another party', await atk.get(`${page}?g=${pau}`));
atk.jar.set(`kiddu_party_${pid}`, `${pau}.${otherVal.split('.')[1]}`); await check('another party signature on pau id', await atk.get(page));
atk.jar.delete(`kiddu_party_${pid}`);
// Blank re-answer: the attacker earns a valid signed cookie for Pau.
const r1 = await answer(atk, pid, { guest: pau });
await check('blank answer for Pau: redirect', r1);
await check('blank answer for Pau: thanks page', await atk.get(pathOf(r1.location)));
await check('blank answer for Pau: next visit', await atk.get(page));
const ownMarkers = (await atk.get(page)).body.includes('party-note-clear');
console.log(`     attacker now sees the "Remove my note" box for Pau: ${ownMarkers}`);
await check('non-blank answer (status no) for Pau then page', await atk.get(pathOf((await answer(atk, pid, { guest: pau, status: 'no' })).location)));
for (const typed of ['pau', ' PAU ', 'Pau  ', 'Pàu', 'Pau\u0301']) {
  const r = await answer(new Phone('x'), pid, { guest: 'new', newChild: typed });
  const ph = new Phone('y'); const rr = await answer(ph, pid, { guest: 'new', newChild: typed });
  await check(`new child typed ${JSON.stringify(typed)}: thanks page`, await ph.get(pathOf(rr.location)));
  console.log(`     -> ${r.location.includes(`g=${pau}`) ? 'matched existing Pau' : `new/other guest (${pathOf(r.location)})`}`);
}
await check('ics', await atk.get(`/api/party/${pid}/ics?lang=en`));
await check('image route (no image)', await atk.get(`/api/party/${pid}/image/xxxxxxxx`));
const ask = await atk.post(`/api/party/${pid}/ask`, { lang: 'en', question: 'Parking?', name: '' });
await check('ask redirect', ask); await check('ask thanks page', await atk.get(pathOf(ask.location)));
await check('ask empty (error redirect)', await atk.post(`/api/party/${pid}/ask`, { lang: 'en', question: ' ' }));
await check('answer with bad status (error redirect)', await atk.post(`/api/party/${pid}/answer`, { lang: 'en', guest: pau, status: 'maybe' }));
await check('answer bad food (error redirect + page)', await atk.get(pathOf((await answer(atk, pid, { guest: pau, food: 'Caviar' })).location)));
await check('host page without key', await atk.get(`${page}/host`));
atk.jar.set(`kiddu_host_${pid}`, 'wrongkey'); await check('host page with wrong key cookie', await atk.get(`${page}/host`));
await check('host link with wrong key', await atk.get(`${page}/k/wrongkeywrongkey`));
await check('host action without key', await atk.post(`/api/party/${pid}/host`, { lang: 'en', action: 'update' }));
atk.jar.delete(`kiddu_host_${pid}`);
await check('home page with guest cookie', await atk.get('/en'));
for (const l of ['ca', 'es']) await check(`page in ${l}`, await atk.get(`/${l}/party/${pid}?g=${pau}`));

console.log('\n== Q2: ordinary use (no tampering) ==');
const fresh = await makeParty(host, 'Nil\nOna\nBiel');
guests = ids((await host.get(`/en/party/${fresh}`)).body);
const [nil, ona, biel] = ['Nil', 'Ona', 'Biel'].map((c) => guests.find((g) => g.child === c).id);
// Two parents, two phones, same child. Mum writes the allergy, Dad answers later and writes something else.
await answer(new Phone('mum'), fresh, { guest: nil, parent: 'Marta', note: 'Severe peanut allergy, EpiPen in bag' });
await answer(new Phone('dad'), fresh, { guest: nil, parent: 'Jordi', note: 'I will pick him up at 19:30' });
let row = await hostRow(host, fresh, 'Nil');
log(row.includes('peanut'), 'second parent from another phone with a different note keeps the allergy note', row);
// Dad answers from his phone without typing his name.
await answer(new Phone('mum'), fresh, { guest: ona, parent: 'Marta' });
await answer(new Phone('dad'), fresh, { guest: ona, parent: '', status: 'no' });
row = await hostRow(host, fresh, 'Ona');
log(!row.includes('Marta'), 'a blank-name answer from another parent is not shown as "answered by" the first parent', row);
// The family removes its note from its own phone.
const own = new Phone('own');
await answer(own, fresh, { guest: biel, note: 'Lactose' });
log((await own.get(`/en/party/${fresh}`)).body.includes('party-note-clear'), 'own phone sees "Remove my note"');
await answer(own, fresh, { guest: biel, clearNote: '1' });
row = await hostRow(host, fresh, 'Biel');
log(!row.includes('Lactose'), '"Remove my note" removes it', row);
// Two parents at the same moment (race): one writes the note, the other sends a blank answer.
let lost = 0; const N = 12;
const racers = await makeParty(host, Array.from({ length: N }, (_, i) => `Kid${String.fromCharCode(97 + i)}`).join('\n'));
const rg = ids((await host.get(`/en/party/${racers}`)).body);
await Promise.all(rg.map((g) => Promise.all([
  answer(new Phone('a'), racers, { guest: g.id, note: 'RACE-NOTE' }),
  answer(new Phone('b'), racers, { guest: g.id }),
])));
const hp = (await host.get(`/en/party/${racers}/host`)).body;
lost = N - (hp.match(/RACE-NOTE/g) ?? []).length;
log(lost === 0, 'simultaneous note + blank answer keeps the note', `${lost}/${N} notes lost`);

// Sanity: the same pair one after the other keeps the note (so the race result is about timing, not the probe).
const seq = await makeParty(host, 'Kim');
const kim = ids((await host.get(`/en/party/${seq}`)).body)[0].id;
await answer(new Phone('a'), seq, { guest: kim, note: 'SEQ-NOTE' });
await answer(new Phone('b'), seq, { guest: kim });
log((await hostRow(host, seq, 'Kim')).includes('SEQ-NOTE'), 'same pair one after the other keeps the note');

console.log('\n== stale signed cookie: what a phone that once answered for a child sees later ==');
const st = await makeParty(host, 'Abril');
const abril = ids((await host.get(`/en/party/${st}`)).body)[0].id;
const nosy = new Phone('nosy');
await answer(nosy, st, { guest: abril, adults: '0' });        // earns a signed cookie (overwrites, accepted finding #6)
await answer(new Phone('family'), st, { guest: abril, adults: '3', note: 'NUTSECRETXYZ', parent: 'Alicesecretname' });
const later = await nosy.get(`/en/party/${st}`);
const adults = /id="pa"[^>]*value="(\d)"/.exec(later.body)?.[1] ?? /value="(\d)"[^>]*id="pa"/.exec(later.body)?.[1];
log(leaks(later).length === 0, 'stale cookie: no note / parent name');
console.log(`     stale cookie pre-fills the family's adults count (not shown anywhere else on the public page): ${adults}`);

console.log(`\nprivacy checks: ${checks.filter(Boolean).length}/${checks.length} without a leak; failures overall: ${fails}`);
