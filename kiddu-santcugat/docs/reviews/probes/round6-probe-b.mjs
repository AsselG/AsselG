// Round 6, second probe file. LOCAL ONLY. HEAD, PREV (586cc01), LIVE (0d72b38) = http://localhost:…; STORE = the store of HEAD and LIVE.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const { HEAD, PREV, LIVE, STORE } = process.env;
for (const u of [HEAD, PREV, LIVE]) if (!/^http:\/\/localhost:/.test(u ?? '')) throw new Error('local servers only');
const post = async (base, url, data, cookie) => { const f = new FormData(); for (const [k, v] of Object.entries(data)) for (const x of [v].flat()) f.append(k, x); return fetch(base + url, { method: 'POST', body: f, redirect: 'manual', headers: cookie ? { cookie } : {} }); };
const make = async (base) => { const p = /party\/([\w-]+)\/host/.exec((await post(base, '/api/party', { lang: 'en', honoree: 'Laia', date: '2099-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nPasta', children: 'Pau\nJan' })).headers.get('location'))[1];
  const h = await (await fetch(`${base}/en/party/${p}`)).text(); const kid = (n) => new RegExp(`<option value="([\\w-]+)"[^>]*>${n}<`).exec(h)[1]; return { p, Pau: kid('Pau'), Jan: kid('Jan') }; };
const jar = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const MUM = (x) => ({ lang: 'en', guest: x.Pau, status: 'yes', food: 'Pizza', sibName: 'Ona', sibFood: 'Pasta', adults: '3', parent: 'Marta', note: 'Nut allergy' });

async function interference() {
  const x = await make(HEAD), own = jar(await post(HEAD, `/api/party/${x.p}/answer`, MUM(x)));
  const file = path.join(STORE, `${encodeURIComponent(`partyans:${x.p}:${x.Pau}`)}.json`), base = JSON.parse(fs.readFileSync(file, 'utf8'));
  const V = { a: { adults: 0, parent: undefined, note: undefined }, b: { adults: 4, parent: 'Zebedia', note: 'SECRETNOTE'.repeat(29) } };
  const name = `kiddu_party_${x.p}=`, sig = own.split('.').pop();
  const cookies = { none: '', own, bareId: name + x.Pau, forged: `${name}${x.Pau}.${'A'.repeat(43)}`, otherChild: `${name}${x.Jan}.${sig}` };
  const t = Date.now(), urls = ['en', 'ca', 'es'].flatMap((l) => ['', `?g=${x.Pau}`, `?g=${x.Pau}&err=food`, `?g=${x.Pau}&err=many`, `?ok=yes&t=${t}`, '?ok=yes&note=kept', '?ok=no&note=removed'].map((q) => `/${l}/party/${x.p}${q}`)).concat(`/api/party/${x.p}/ics?lang=en`);
  // Next puts a random id in each response (replaced by ID) and sends the page in pieces whose order can vary (so also compare sorted).
  const get = async (u, c, rsc) => { const r = await fetch(HEAD + u, { headers: { ...(c && { cookie: c }), ...(rsc && { RSC: '1' }) }, redirect: 'manual' }); const b = (await r.text()).replace(/(\\?",\\?")[\w-]{21}[a-z](\\?",\{)/g, '$1ID$2'); return { raw: b.replace(/DTSTAMP:\S+/, ''), sorted: `${r.status}` + [...b.replace(/DTSTAMP:\S+/, '')].sort().join('') , b }; };
  const count = { n: 0, words: 0, sameDataRaw: 0, privateRaw: 0, sameDataSorted: 0, privateSorted: 0 }; let shown = false;
  const all = async (v) => { fs.writeFileSync(file, JSON.stringify({ ...base, ...V[v] })); return Promise.all(Object.entries(cookies).flatMap(([cn, c]) => urls.flatMap((u) => (u.startsWith('/api') ? [0] : [0, 1]).map(async (rsc) => [`${cn} ${u} ${rsc}`, await get(u, c, rsc)])))).then((e) => new Map(e)); };
  const a1 = await all('a'), a2 = await all('a'), b1 = await all('b');
  for (const [k, r] of a1) { count.n++; const s = a2.get(k), d = b1.get(k);
    if (/Zebedia|SECRETNOTE/.test(d.b)) count.words++;
    if (r.raw !== s.raw) { count.sameDataRaw++; if (!shown) { shown = true; const i = [...r.raw].findIndex((ch, j) => ch !== s.raw[j]); console.log('noise example, same data twice:', JSON.stringify(r.raw.slice(i - 60, i + 40)), 'vs', JSON.stringify(s.raw.slice(i - 60, i + 40))); } }
    if (r.raw !== d.raw) count.privateRaw++; if (r.sorted !== s.sorted) count.sameDataSorted++;
    if (r.sorted !== d.sorted) { count.privateSorted++; if (count.privateSorted < 3) { const i = [...r.raw].findIndex((ch, j) => ch !== d.raw[j]); console.log('PRIVATE DIFF', k, JSON.stringify(r.raw.slice(i - 80, i + 60)), 'vs', JSON.stringify(d.raw.slice(i - 80, i + 60))); } } }
  console.log('Q1 interference', count);
  // Control: a PUBLIC field changes (the food). The same comparison must notice it on every invitation page.
  V.c = { ...V.a, food: 'Pasta' }; const c1 = await all('c'); let seen = 0, pages = 0;
  for (const [k, r] of a1) if (!k.includes('/api/')) { pages++; if (c1.get(k).sorted !== r.sorted) seen++; }
  console.log(`Q1 control: ${seen} of ${pages} pages differ when a public field changes`);
}
async function back(base, label) {
  const browser = await chromium.launch(), x = await make(base), c = await browser.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true }), pg = await c.newPage();
  const [n, v] = jar(await post(base, `/api/party/${x.p}/answer`, MUM(x))).split(/=(.*)/); await c.addCookies([{ name: n, value: v, url: base }]);
  await pg.goto(`${base}/en/party/${x.p}`, { waitUntil: 'networkidle' }); await pg.locator('#pg').selectOption(x.Jan);
  await pg.goto(`${base}/en/privacy`); await pg.goBack({ waitUntil: 'networkidle' });
  await pg.locator('#pg').selectOption(x.Pau); await pg.locator('input[name=status][value=yes]').check(); await pg.locator('#pf').selectOption('Pizza');
  await pg.locator('[data-testid=party-send]').click(); await pg.locator('[data-testid=party-thanks]').waitFor();
  console.log(`Q2 Back, ${label}: brothers and sisters listed for Pau afterwards:`, await pg.locator('[data-child=Pau] [data-testid=party-siblings]').allInnerTexts()); await browser.close();
}
async function liveStale() {
  const x = await make(LIVE), stranger = jar(await post(LIVE, `/api/party/${x.p}/answer`, { lang: 'en', guest: x.Pau, status: 'yes', food: 'Pizza', adults: '0' }));
  await post(LIVE, `/api/party/${x.p}/answer`, MUM(x));
  for (const [l, b] of [['live', LIVE], ['ef2ea32', HEAD]]) { const h = await (await fetch(`${b}/en/party/${x.p}`, { headers: { cookie: stranger } })).text(); console.log(`Q3 ${l}: earlier phone's page has adults field`, /<input[^>]*name="adults"[^>]*>/.exec(h)[0], '| note:', h.includes('Nut allergy'), '| parent:', h.includes('Marta')); }
}
await Promise.all([interference(), back(HEAD, 'ef2ea32'), back(PREV, '586cc01'), liveStale()]);
