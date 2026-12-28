// Round 12 probes X1-X8: the review page of the built site. Needs `npm run build`. Local only.
// node docs/reviews/probes/round12-web.mjs <empty dir for store and shots>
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
  const one = async (o) => { s.feed = [{ title: 'Contes', id: String(Math.random()).slice(2), ...o }, other]; for (const f of fs.readdirSync(`${dir}/today`)) fs.rmSync(`${dir}/today/${f}`); await job('2026-12-28'); await open('Contes'); };
  fs.mkdirSync(`${dir}/today`, { recursive: true });
  const fill = async (o) => { for (const [k, v] of Object.entries(o)) await p.locator(`#${k}`).fill(v); };
  const answer = () => new URL(p.url()).search || 'the queue';
  const family = async (day = '2026-12-29') => { const q = await (await ctx(`${day}T09:00`)).newPage(); const r = await q.goto(`${base}/en/item/s-${draft('Contes').id}`); return r.status() === 200 ? { place: await q.getByTestId('place').innerText().catch(() => null), address: await q.getByTestId('address').innerText(), directions: await q.getByTestId('directions').getAttribute('href') } : r.status(); };
  const nv = () => p.locator('form[action="/api/admin/draft"]').evaluate((f) => { f.noValidate = true; });
  // X1: refusals, for an event that waits and for one families see. Nothing may be stored.
  const tries = { 'age 120': { ageMin: '120' }, 'age 12 to 3': { ageMin: '12', ageMax: '3' }, 'age -1': { ageMin: '-1' }, 'price 501': { price: '501' }, 'no title': { title: ' ' }, 'Madrid': { lat: '40.4168', lng: '-3.7038' }, 'swapped point': { lat: '2.08', lng: '41.46' }, 'no point': { lat: '', lng: '' }, 'link example.org': { bookingUrl: 'example.org' }, 'link javascript:': { bookingUrl: 'javascript:alert(1)' }, 'link http://': { bookingUrl: 'http://example.org' }, 'first address': { address: 'Carrer Major, 3' }, 'new name': { placeName: 'Teatre Nou' }, 'new town': { town: 'Rubí' }, 'point 1 km away': { lat: '41.478' }, 'point 100 m away': { lat: '41.4699' } };
  for (const live of [false, true]) { const got = {}; for (const [n, v] of Object.entries(tries)) { await one({}); if (live) { await press('Publish'); await open('Contes'); } const whole = JSON.stringify(draft('Contes')); await nv(); await fill(v); await press('Publish'); got[n] = [answer(), JSON.stringify(draft('Contes')) === whole ? 'nothing stored' : 'stored']; } say(`X1 refused; event ${live ? 'families see' : 'waiting'}:`, got); }
  // X2: the day.
  const days = {}; const day = async (n, o, v) => { await one(o); await fill(v); await press('Publish'); days[n] = [answer(), pub('Contes').map((i) => `${i.start} to ${i.end}`)]; };
  await day('one day, new start day, old end', { hora: '11:00 - 12:00' }, { start: '2027-01-12T11:00' }); await day('one day, earlier start day, old end', { hora: '11:00 - 12:00' }, { start: '2027-01-04T11:00' }); await day('both', { hora: '11:00 - 12:00' }, { start: '2027-01-12T11:00', end: '2027-01-12T12:00' });
  await day('two days (5 and 6), start moved to the 4th, old end', { to: '06/01/2027', hora: '22:00 - 01:00' }, { start: '2027-01-04T22:00' }); say('X2', days);
  // X3: name and point typed together, the town forgotten.
  await one({}); await fill({ placeName: 'Teatre La Sala', lat: '41.4925', lng: '2.0325' }); await press('Publish'); say('X3 name and point in Rubí, town untouched, no tick:', { answer: answer(), family: await family() });
  await one({}); await fill({ town: 'Rubí' }); await p.locator('#knownPlace').selectOption({ index: 2 }); await press('Publish'); say('X3b known place from the list and another town:', { answer: answer(), family: await family() });
  // X4: long values from the town hall, published without touching them; a long link.
  const long = 'Sala infantil de la Biblioteca Central Gabriel Ferrater, a la plaça de la Vila, edifici nou'; await one({ lloc: long, title: `Contes ${'molt '.repeat(25)}llargs` }); await fill({ bookingUrl: `https://example.org/?q=${'x'.repeat(300)}` }); await press('Publish');
  const L = draft('Contes').item; say('X4 long values:', { answer: answer(), feedPlace: long, publishedPlace: L.placeName, titleKept: L.title.ca.length, of: s.feed[0].title.trim().length, linkKept: L.bookingUrl?.length, linkOf: 323 });
  // X5: second entry + new text, two mornings, taken off at once after publishing.
  await one({}); await press('Publish'); s.feed.push({ ...s.feed[0], title: 'CANCEL·LAT Contes', id: '2' }); s.feed[0] = { ...s.feed[0], desc: 'Conta contes amb la Marta.' }; await job('2026-12-29'); await job('2026-12-30'); await open('Contes'); const m = await p.getByTestId('issue').allInnerTexts(); await press('Publish'); const shown = pub('Contes').length; s.feed[0].desc = 'Conta contes amb la Laia.'; await job('2026-12-31'); await open('Contes'); say('X5 second morning; answered; then only the text changes:', { m, shown, later: await p.getByTestId('issue').allInnerTexts() });
  // X6: the real page of the first entry removed: only the cancelled one is left.
  s.feed.shift(); await job('2027-01-01'); await open('Contes'); await press('Publish'); say('X6 only the cancelled entry is left:', { answer: answer(), alert: await alert(), public: pub('Contes') });
  // X7: an editor's "Take off" button and the page after it; feed switched off and on again.
  await one({}); await press('Publish'); const cfg = `${dir}/today.json`, was = fs.readFileSync(cfg, 'utf8'); fs.writeFileSync(cfg, was.replace('"enabled":true', '"enabled":false')); await job('2026-12-29'); await open('Contes'); const off = { public: pub('Contes').length, unread: await p.getByTestId('unread').count(), issues: await p.getByTestId('issue').allInnerTexts() }; fs.writeFileSync(cfg, was); await job('2026-12-30'); await job('2026-12-31'); await open('Contes');
  say('X7 feed off, then on again, nothing changed:', { off, on: { public: pub('Contes').length, status: draft('Contes').status, unread: await p.getByTestId('unread').count(), issues: await p.getByTestId('issue').allInnerTexts() } });
  // X8: small phone, every message; strangers.
  await one({}); await press('Publish'); Object.assign(s.feed[0], { hora: '17:00', x: '2,0400', lloc: 'Teatre-Auditori Sant Cugat, Sala petita' }); await job('2026-12-29'); const id = draft('Contes').id, small = {};
  for (const colorScheme of ['light', 'dark']) { const c = await ctx('2026-12-29T09:00', { ...phone, colorScheme }); await login(c); const q = await c.newPage(), errs = []; q.on('pageerror', (e) => errs.push(String(e))); for (const e of ['value', 'end', 'point', 'both']) { await q.goto(`${base}/en/admin/queue/${id}?error=${e}`); const cut = await q.evaluate(() => ['start', 'end', 'placeName', 'address'].map((f) => { const x = document.getElementById(f); return x.scrollWidth > x.clientWidth ? f : null; }).filter(Boolean)); small[`${colorScheme} ${e}`] = { ...(await look(q)), cut, errs }; } await q.screenshot({ path: `${dir}/x8-${colorScheme}.png`, fullPage: true }); }
  const out = await ctx('2026-12-29T09:00'), codes = {}; codes.page = (await out.request.get(`${base}/en/admin/queue/${id}`)).status(); for (const a of ['publish', 'save', 'reject']) codes[a] = (await out.request.post(`${base}/api/admin/draft`, { form: { lang: 'en', id, action: a, reason: 'x' }, maxRedirects: 0 })).status(); codes.job = (await out.request.post(`${base}/api/gather`)).status(); codes.forgedCookie = (await out.request.get(`${base}/en/admin/queue/${id}`, { headers: { cookie: 'kiddu_admin=1; admin=1' } })).status(); say('X8', { small, codes });
};
try { await site(3232, 'today', false, today); } catch (e) { console.log('PROBE STOPPED', e); process.exitCode = 1; } finally { await b.close(); }
