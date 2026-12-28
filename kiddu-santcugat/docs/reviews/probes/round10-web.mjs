// Round 10 probes B1-B6: the built site through its own pages. Needs `npm run build`. Local only.
// node docs/reviews/probes/round10-web.mjs <empty dir for store and shots> <kids.xml> <town.xml>   (saved copies of the town hall's two feeds)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
const [dir, kidsFile, townFile] = process.argv.slice(2), KEY = 'local-probe-key', AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const say = (n, x) => console.log(`\n${n}\n  `, JSON.stringify(x));
const rss = (l) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi>${e.to ?? ''}</datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[${e.lloc ?? 'Plaça Barcelona'}]]></lloc><x>${e.x ?? '2,0823'}</x><y>${e.y ?? '41,469'}</y></item>`).join('')}</channel></rss>`;
const words = { titles_with: ['famili', 'infant', 'infantil', 'nens', 'canalla', 'titelles', 'contes', 'reis', 'patge', 'patgessa', 'fanalets', 'trenet', 'cinema de nadal', 'una hora de magia'], titles_without: ['va x tu', 'va per tu', 'joves', 'adults', 'sorteig', 'conferencia', 'xerrada'] };
const b = await chromium.launch();
async function site(port, name, auto, work) {
  const s = { feed: [], real: false }, feed = http.createServer((q, r) => { if (q.url === '/robots.txt') return r.end(''); r.setHeader('content-type', 'text/xml'); r.end(s.real ? fs.readFileSync(q.url === '/a' ? kidsFile : townFile) : rss(s.feed)); });
  await new Promise((ok) => feed.listen(0, ok)); const at = `http://localhost:${feed.address().port}`;
  fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify({ areas: { 'sant-cugat': [{ id: 'a', type: 'rss', url: `${at}/a`, enabled: true }, ...(auto ? [{ id: 'b', type: 'rss', url: `${at}/b`, enabled: true, ...words }] : [])] } }));
  const store = `${dir}/${name}`, base = `http://localhost:${port}`;
  const srv = spawn('npx', ['next', 'start', '-p', String(port)], { detached: true, stdio: 'ignore', env: { ...process.env, KIDDU_STORE_DIR: store, KIDDU_TEST_HOOKS: '1', KIDDU_ADMIN_KEY: KEY, KIDDU_SOURCES_PATH: `${dir}/${name}.json`, KIDDU_SITE_OVERRIDES: JSON.stringify({ publishing: { auto_publish: auto }, catalogue: { include_demo_data: !auto }, pipeline: { request_delay_ms: 0 } }) } });
  try {
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`${base}/api/health`)).status) break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    const docs = (p) => fs.readdirSync(store).filter((f) => f.endsWith('.json') && f.startsWith(encodeURIComponent(p))).map((f) => JSON.parse(fs.readFileSync(`${store}/${f}`, 'utf8')));
    const ctx = async (now, o = {}) => { const c = await b.newContext(o); await c.addCookies([{ name: 'kiddu_now', value: now, url: base }]); return c; };
    const login = (c) => c.request.post(`${base}/api/admin/login`, { form: { key: KEY, lang: 'en' } });
    const jobs = await ctx('2026-12-27T05:23'), job = async (day) => { await jobs.addCookies([{ name: 'kiddu_now', value: `${day}T05:23`, url: base }]); return (await jobs.request.post(`${base}/api/gather?type=rss`, { headers: { authorization: `Bearer ${KEY}` } })).json(); };
    const ed = await ctx('2026-12-28T09:00'); await login(ed); const p = await ed.newPage();
    const draft = (t) => docs('draft:').find((d) => d.item.title.ca.includes(t)), open = (t) => p.goto(`${base}/en/admin/queue/${draft(t).id}`);
    const pub = (t) => Object.values(docs('catalogue:items')[0] ?? {}).filter((i) => i.title.ca.includes(t)).map((i) => ({ start: i.start, end: i.end, place: i.placeName, at: [i.lat, i.lng] }));
    const press = async (n) => { await Promise.all([p.waitForNavigation(), p.getByRole('button', { name: n, exact: true }).click()]); };
    const alert = async () => (await p.getByTestId('admin-error').count()) ? p.getByTestId('admin-error').innerText() : null;
    const look = async (q) => { await q.waitForTimeout(400); await q.evaluate(AXE); return { wide: await q.evaluate(() => document.documentElement.scrollWidth), axe: (await q.evaluate(() => axe.run(document, { resultTypes: ['violations'] }))).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id) }; };
    await work({ s, base, docs, ctx, login, job, ed, p, draft, open, pub, press, alert, look, name });
  } finally { process.kill(-srv.pid); feed.close(); }
}
const phone = { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, other = { title: 'Altre infantil', id: 'z', day: '20/02/2027' };
const today = async ({ s, base, docs, ctx, login, job, p, draft, open, pub, press, alert, look }) => {
  // B1: an event on a known place; the text says it moves; the editor types the new place and leaves "Known place" alone.
  const known = JSON.parse(fs.readFileSync('data/places.json', 'utf8')).find((x) => x.id === 'placa-octavia');
  s.feed = [{ title: 'Contes', id: '1', lloc: known.name, x: String(known.lng), y: String(known.lat) }, other]; await job('2026-12-28'); await open('Contes'); await press('Publish');
  s.feed[0].desc = "Avís: l'activitat es trasllada al Teatre Mira-sol"; await job('2026-12-29'); await open('Contes');
  const list = await p.locator('#knownPlace').evaluate((x) => x.selectedOptions[0].text), asked = await p.getByTestId('difference').count();
  await p.locator('#placeName').fill('Teatre Mira-sol'); await p.locator('#address').fill('Mira-sol'); await p.locator('#lat').fill('41.4700'); await p.locator('#lng').fill('2.0600'); await press('Publish');
  say('B1 the editor typed "Teatre Mira-sol", 41.47, 2.06 and pressed Publish:', { knownPlaceStillSaid: list, differencesShown: asked, answer: new URL(p.url()).pathname + new URL(p.url()).search, public: pub('Contes') });
  // B2: no time in the feed, the last day changes.
  s.feed = [{ title: 'Pessebre', id: '2', day: '02/01/2027', to: '08/01/2027', hora: 'Matins' }, other]; await job('2026-12-29'); await open('Pessebre'); await press('Publish'); s.feed[0].to = '05/01/2027'; await job('2026-12-30'); await open('Pessebre');
  const page = { differences: await p.getByTestId('difference').count(), endsField: await p.locator('#end').inputValue(), sourceText: (await p.getByTestId('source-text').innerText()).replace(/\n+/g, ' / ') }; await p.screenshot({ path: `${dir}/b2.png`, fullPage: true }); await press('Publish'); await job('2027-01-07');
  const fam = await (await ctx('2027-01-07T09:00')).newPage(); await fam.goto(`${base}/en/item/s-${draft('Pessebre').id}`); say('B2 it ends on the 5th now, not the 8th:', { page, publicOnThe7th: pub('Pessebre'), aParentSees: (await fam.locator('article').innerText()).replace(/\s+/g, ' ').slice(0, 200) });
  // B3: a page left open while the last day changes twice; the editor chose "the draft".
  s.feed = [{ title: 'Expo', id: '3', day: '02/01/2027', to: '08/01/2027' }, other]; await job('2026-12-28'); await open('Expo'); await press('Publish'); s.feed[0].to = '09/01/2027'; await job('2026-12-29'); await open('Expo'); const sees = await p.getByTestId('difference').innerText();
  s.feed[0].to = '03/01/2027'; await job('2026-12-30'); await p.getByLabel(/The draft, as in/).check(); await press('Publish'); const answer = await alert(); await job('2026-12-31'); say('B3 the open page shows the 9th, the feed says the 3rd since this morning; "the draft", Publish:', { sees, answer, public: pub('Expo'), draftNow: draft('Expo').status });
  // B4: a confirmed event is public; the editor corrects the time and forgets the box.
  s.feed = [{ title: 'Circ', id: '4' }, other]; await job('2026-12-28'); s.feed[0].title = 'CANCEL·LAT Circ'; await job('2026-12-29'); await open('Circ'); await p.getByLabel(/I checked/).check(); await press('Publish'); const first = pub('Circ');
  await open('Circ'); await p.locator('#start').fill('2027-01-05T18:00'); await press('Publish'); say('B4 published although cancelled; then corrected to 18:00 without ticking the box again:', { first, answer: await alert(), note: await p.getByTestId('live-note').innerText(), draftSays: draft('Circ').item.start, status: draft('Circ').status, public: pub('Circ') });
  // B5: strangers; old address; the review page with differences on a small phone.
  s.feed = [{ title: 'Titelles', id: '5' }, other]; await job('2026-12-28'); await open('Titelles'); await press('Publish'); Object.assign(s.feed[0], { hora: '17:00', lloc: 'Teatre-Auditori Emma Vilarasau Sant Cugat', x: '2,0400' }); await job('2026-12-29');
  const id = draft('Titelles').id, out = await ctx('2026-12-29T09:00'), codes = {}; for (const u of [`/en/admin/queue/${id}`, '/en/admin/queue?status=withdrawn']) codes[u.replace(id, 'ID')] = (await out.request.get(base + u)).status(); for (const a of ['publish', 'save', 'reject']) codes[a] = (await out.request.post(`${base}/api/admin/draft`, { form: { lang: 'en', id, action: a, reason: 'x', 'use-when': '0' }, maxRedirects: 0 })).status();
  codes.job = (await out.request.post(`${base}/api/gather`)).status();
  const small = {}; for (const colorScheme of ['light', 'dark']) { const c = await ctx('2026-12-29T09:00', { ...phone, colorScheme }); await login(c); const q = await c.newPage(); await q.goto(`${base}/en/admin/queue/${id}?error=changed&was=${encodeURIComponent('<img src=x onerror=window.pwn=1>')}`); small[colorScheme] = { ...(await look(q)), radioRows: await q.getByTestId('difference').locator('label').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().height))), scriptRan: !!(await q.evaluate(() => window.pwn)) }; await q.screenshot({ path: `${dir}/review-${colorScheme}.png`, fullPage: true }); await q.goto(`${base}/en/admin/queue?status=withdrawn`); small[`${colorScheme} list`] = await look(q); }
  say('B5 without the key, and at 320 px:', { codes, small });
};
const proposed = async ({ s, base, ctx, job, look }) => {
  // B6: the real agenda on a 320 px phone.
  s.real = true; const r = await job('2026-12-28'); const errs = [];
  for (const [lang, colorScheme] of [['ca', 'dark'], ['es', 'light']]) {
    const q = await (await ctx('2026-12-28T09:00', { ...phone, colorScheme })).newPage(); q.on('pageerror', (e) => errs.push(String(e))); await q.goto(`${base}/${lang}`); await q.waitForSelector('.leaflet-marker-icon'); await q.locator('.leaflet-container').scrollIntoViewIfNeeded(); await q.waitForTimeout(400);
    const groups = () => q.getByTestId('pin-group').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { n: +e.textContent, covered: !e.contains(document.elementFromPoint(r.x + 22, r.y + 22)), x: r.x, y: r.y }; }));
    const box = await q.locator('.leaflet-container').boundingBox(), seen = (g) => g.filter((x) => x.x > box.x && x.y > box.y && x.x + 44 < box.x + box.width && x.y + 44 < box.y + box.height), first = await groups(), steps = [], size = await look(q);
    for (let n = 0; n < 8; n++) { const g = seen(await groups()).sort((a, c) => c.n - a.n)[0]; if (!g) break; await q.touchscreen.tap(g.x + 22, g.y + 22); await q.waitForTimeout(500); steps.push([g.n, (await groups()).length, await q.getByTestId('pin').count()]); }
    say(`B6 ${lang}: number pins, then tapping the biggest until single pins show [its number, groups after, single pins after]:`, { published: r.totals.published, groups: first.length, sum: first.reduce((x, g) => x + g.n, 0), coveredInView: seen(first).filter((g) => g.covered).length, inView: seen(first).length, size, steps, errs });
    if (lang === 'ca') await q.screenshot({ path: `${dir}/map-after.png` });
  }
};
try { for (const r of await Promise.allSettled([site(3221, 'today', false, today), site(3222, 'proposed', true, proposed)])) if (r.status === 'rejected') { console.log('PROBE STOPPED', r.reason); process.exitCode = 1; } } finally { await b.close(); }
