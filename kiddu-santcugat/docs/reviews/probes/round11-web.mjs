// Round 11 probes W1-W6: the built site through its own pages. Needs `npm run build`. Local only.
// node docs/reviews/probes/round11-web.mjs <empty dir for store and shots>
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
  const now = () => ({ answer: new URL(p.url()).search || 'the queue', public: pub('Contes') });
  // W1: the town hall writes a new address in the text; the editor types it. The event had no address (8 of 10 in the agenda).
  await one({}); await press('Publish'); const before = pub('Contes'); s.feed[0].desc = "Avís: l'activitat es trasllada al carrer Major, 3"; await job('2026-12-29'); await open('Contes');
  await fill({ address: 'Carrer Major, 3' }); await press('Publish'); const fam = await (await ctx('2026-12-29T09:00')).newPage(); await fam.goto(`${base}/en/item/s-${draft('Contes').id}`);
  say('W1 only the address typed, no tick:', { before, ...now(), familySees: { place: await fam.getByTestId('place').innerText(), address: await fam.getByTestId('address').innerText(), directions: await fam.getByTestId('directions').getAttribute('href') } });
  await one({}); await fill({ placeName: 'Teatre Nou' }); await press('Publish'); say('W1b only the name typed, no tick (control):', now());
  // W2: refusals store nothing, for a published event.
  await one({}); await press('Publish'); const id = draft('Contes').id, whole = JSON.stringify(draft('Contes')), got = {};
  const tries = { 'name on the old point': async () => fill({ placeName: 'Teatre Nou' }), 'list and name': async () => { await p.locator('#knownPlace').selectOption({ index: 2 }); await fill({ placeName: 'Teatre Nou' }); }, 'no start': async () => fill({ start: '' }), 'ends before it starts': async () => fill({ end: '2027-01-05T09:00' }), 'no point': async () => fill({ lat: '', lng: '' }) };
  for (const [n, f] of Object.entries(tries)) { await open('Contes'); await f(); await press('Publish'); got[n] = [new URL(p.url()).search, JSON.stringify(draft('Contes')) === whole ? 'nothing stored' : 'STORED']; }
  say('W2 refused, for an event families see:', got);
  Object.assign(s.feed[0], { hora: '17:00' }); await job('2026-12-29'); await open('Contes'); const w = JSON.stringify(draft('Contes')); await p.getByLabel(/The source now/).check(); await fill({ start: '2027-01-05T18:00' }); await press('Publish'); say('W2b typed 18:00 and chose the source (17:00):', { ...now(), stored: JSON.stringify(draft('Contes')) !== w });
  await open('Contes'); await p.getByLabel(/The draft, as in/).check(); await fill({ start: '2027-01-05T18:00' }); await press('Publish'); say('W2c typed 18:00 and chose the draft:', now());
  // W3: values the form cannot hold.
  await one({ desc: 'Edat: +18 anys. Preu: 7€' }); const ages = [await p.locator('#ageMin').inputValue(), await p.locator('#price').inputValue()]; await fill({ price: '600' }); await press('Publish'); const it = draft('Contes').item; say('W3 the form said age from / price', { form: ages, typedPrice: 600, ...now(), storedAgeMin: it.ageMin, storedPrice: it.price });
  // W4: the note about the second, cancelled entry, two mornings later, on the page itself.
  await one({}); await press('Publish'); s.feed.push({ ...s.feed[0], title: 'CANCEL·LAT Contes', id: '2' }); s.feed[0] = { ...s.feed[0], desc: 'Conta contes amb la Marta.' }; await job('2026-12-29'); await open('Contes'); const m1 = await p.getByTestId('issue').allInnerTexts(); await job('2026-12-30'); await open('Contes'); const m2 = await p.getByTestId('issue').allInnerTexts(), says = /cancel/i.test(await p.locator('.review-grid').innerText()); await p.screenshot({ path: `${dir}/w4.png`, fullPage: true }); await press('Publish'); await job('2026-12-31');
  say('W4 second entry cancelled and a new text, same morning:', { firstMorning: m1, secondMorning: m2, pageMentionsCancelledAnywhere: says, ...now() });
  // W5: only the point moved; only the text changed; an open page after each.
  await one({ desc: 'Conta contes. Cal inscripció.' }); await press('Publish'); s.feed[0].x = '2,0400'; await job('2026-12-29'); await open('Contes'); const point = await p.getByTestId('difference').innerText(), map = await p.getByRole('link', { name: /on a map/ }).getAttribute('href');
  s.feed[0].x = '2,0823'; s.feed[0].desc = 'Conta contes. Nou horari: 17 h.'; await job('2026-12-30'); await p.getByLabel(/The draft, as in/).check(); await press('Publish'); const stale = await alert(); await open('Contes');
  say('W5', { point, map, stale, issue: await p.getByTestId('issue').allInnerTexts(), marked: await p.locator('[data-testid=source-text] mark').allInnerTexts(), gone: await p.getByTestId('text-removed').innerText() });
  // W6: the page on a small phone; strangers.
  s.feed[0].x = '2,0400'; await job('2026-12-31'); const small = {}; for (const colorScheme of ['light', 'dark']) { const c = await ctx('2026-12-31T09:00', { ...phone, colorScheme }); await login(c); const q = await c.newPage(); const errs = []; q.on('pageerror', (e) => errs.push(String(e))); await q.goto(`${base}/en/admin/queue/${draft('Contes').id}?error=point`); small[colorScheme] = { ...(await look(q)), pointOkRow: await q.locator('label:has([name=pointOk])').evaluate((e) => Math.round(e.getBoundingClientRect().height)), mapLink: await q.getByRole('link', { name: /on a map/ }).evaluate((e) => Math.round(e.getBoundingClientRect().height)), errs }; await q.screenshot({ path: `${dir}/w6-${colorScheme}.png`, fullPage: true }); }
  const out = await ctx('2026-12-29T09:00'), codes = {}; codes.page = (await out.request.get(`${base}/en/admin/queue/${draft('Contes').id}`)).status(); for (const a of ['publish', 'save', 'reject']) codes[a] = (await out.request.post(`${base}/api/admin/draft`, { form: { lang: 'en', id: draft('Contes').id, action: a, reason: 'x' }, maxRedirects: 0 })).status(); codes.job = (await out.request.post(`${base}/api/gather`)).status(); say('W6', { small, codes });
};
try { await site(3231, 'today', false, today); } catch (e) { console.log('PROBE STOPPED', e); process.exitCode = 1; } finally { await b.close(); }
