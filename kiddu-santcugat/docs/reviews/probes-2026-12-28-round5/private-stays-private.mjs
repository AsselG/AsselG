// Round 5 probe: looks for a family's note and the parent's name on every public surface, with forged cookies. Local only.
const BASE = process.argv[2] ?? 'http://localhost:3202';
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(BASE)) throw new Error('local servers only');
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };
const post = (path, o, cookie = '') => fetch(BASE + path, { method: 'POST', body: form({ lang: 'en', ...o }), redirect: 'manual', headers: { cookie } });
const make = async () => {
  const r = await post('/api/party', { honoree: 'Laia', date: '2099-01-15', time: '17:30', venue: 'Park', menu: 'Pizza', children: 'Pau\nJan' });
  const id = /party\/([\w-]+)\/host/.exec(r.headers.get('location'))[1];
  const html = await (await fetch(`${BASE}/en/party/${id}`)).text();
  return { id, gid: /<option value="([\w-]{8})">Pau</.exec(html)[1], jan: /<option value="([\w-]{8})">Jan</.exec(html)[1] };
};
const jar = (r) => (r.headers.get('set-cookie') ?? '').split(';')[0];
const a = await make(), b = await make();
const mum = jar(await post(`/api/party/${a.id}/answer`, { guest: a.gid, status: 'yes', food: 'Pizza', parent: 'Zzmarta', note: 'Zznutallergy', adults: '3' }));
const other = jar(await post(`/api/party/${b.id}/answer`, { guest: b.gid, status: 'yes', food: 'Pizza' }));
const janCookie = jar(await post(`/api/party/${a.id}/answer`, { guest: a.jan, status: 'yes', food: 'Pizza' }));
const n = `kiddu_party_${a.id}`, sig = (c) => c.split('=')[1].split('.')[1];
const cookies = { none: '', 'plain id': `${n}=${a.gid}`, 'made-up signature': `${n}=${a.gid}.${'A'.repeat(43)}`, "other party's signature": `${n}=${a.gid}.${sig(other)}`, "other child's signature": `${n}=${a.gid}.${sig(janCookie)}`, "family's own cookie": mum };
const page = `/en/party/${a.id}`;
const urls = [page, `${page}?g=${a.gid}`, `${page}?g=${a.gid}&ok=yes&note=removed`, `${page}?err=food&g=${a.gid}`, `/api/party/${a.id}/ics?lang=en`, '/en', `${page}/host`, `/en/admin/parties/${a.id}`];
let bad = 0;
for (const [who, cookie] of Object.entries(cookies)) {
  const out = [];
  for (const u of urls) { const r = await fetch(BASE + u, { headers: { cookie } }); const t = await r.text(); const leak = /Zzmarta|Zznutallergy/.test(t); if (leak) bad++; out.push(`${r.status}${leak ? ' LEAK' : ''}`); }
  console.log(who.padEnd(24), out.join(' '));
}
// The new-child path with an existing name, blank and not blank: the reply and the next page.
for (const name of ['pau', 'PAU ', ' Pau', 'Páu']) for (const note of ['', 'x']) {
  const r = await post(`/api/party/${a.id}/answer`, { guest: 'new', newChild: name, status: 'yes', food: 'Pizza', note });
  const t = await (await fetch(r.headers.get('location'), { headers: { cookie: jar(r) } })).text();
  const leak = /Zzmarta|Zznutallergy/.test(t + r.headers.get('location')); if (leak) bad++;
  console.log(`new child ${JSON.stringify(name)} note ${JSON.stringify(note)}`.padEnd(32), r.status, r.headers.get('location').replace(/.*\?/, '?').replace(/t=\d+/, 't=…'), leak ? 'LEAK' : 'clean');
}
console.log('leaks:', bad);
