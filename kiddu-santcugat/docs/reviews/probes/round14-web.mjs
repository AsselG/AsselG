// Round 14 probe X1-X3: what the editor and a stranger see on the built site (npm run build first). Local only; no request leaves this machine.
// Run in kiddu-santcugat:  node docs/reviews/probes/round14-web.mjs <empty folder for the store and screenshots>
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
const dir = process.argv[2], KEY = 'local-probe-key', AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8'), base = 'http://localhost:3244', store = `${dir}/store`;
const say = (n, x) => console.log(`\n${n}\n  `, JSON.stringify(x));
let list = [{ title: 'Contes', id: '1' }, { title: 'Circ', id: '2' }, { title: 'Altre', id: '3', day: '20/02/2027' }], fail = false;
const rss = () => `<rss><channel>${list.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id}</guid><tipus>${e.tipus ?? 'Infantils'}</tipus><link>https://example.org/x</link><description></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi></datafi><hora>11:00</hora><lloc>Plaça Barcelona</lloc><x>2,0823</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const feed = http.createServer((q, r) => { if (q.url === '/robots.txt') return r.end(''); if (fail) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/xml'); r.end(rss()); });
await new Promise((ok) => feed.listen(0, ok));
const src = (x) => fs.writeFileSync(`${dir}/s.json`, JSON.stringify({ areas: { 'sant-cugat': [{ id: 'a', name: 'Town hall', type: 'rss', url: `http://localhost:${feed.address().port}/${x}`, enabled: true, types_with: ['Infantils'] }] } })); src('a');
const srv = spawn('npx', ['next', 'start', '-p', '3244'], { detached: true, stdio: 'ignore', env: { ...process.env, KIDDU_STORE_DIR: store, KIDDU_TEST_HOOKS: '1', KIDDU_ADMIN_KEY: KEY, KIDDU_SOURCES_PATH: `${dir}/s.json`, KIDDU_SITE_OVERRIDES: JSON.stringify({ publishing: { auto_publish: true }, catalogue: { include_demo_data: false }, pipeline: { request_delay_ms: 0 } }) } });
const b = await chromium.launch();
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`${base}/api/health`)).status) break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const ctx = async (now, o = {}) => { const c = await b.newContext(o); await c.addCookies([{ name: 'kiddu_now', value: now, url: base }]); return c; }, login = (c) => c.request.post(`${base}/api/admin/login`, { form: { key: KEY, lang: 'en' } });
  const jobs = await ctx('2026-12-28T04:23'), night = async (day) => { await jobs.addCookies([{ name: 'kiddu_now', value: `${day}T04:23`, url: base }]); for (const t of ['rss', 'overpass']) await jobs.request.post(`${base}/api/gather?type=${t}`, { headers: { authorization: `Bearer ${KEY}` } }); };
  const draft = (t) => fs.readdirSync(store).filter((f) => f.startsWith(encodeURIComponent('draft:')) && f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(`${store}/${f}`, 'utf8'))).find((d) => d.item.title.ca.includes(t));
  const ed = await ctx('2026-12-28T09:00', { viewport: { width: 320, height: 640 } }); await login(ed); const p = await ed.newPage(), open = (t) => p.goto(`${base}/en/admin/queue/${draft(t).id}`);
  const family = async (t, day) => { const c = await ctx(`${day}T08:00`), r = await c.request.get(`${base}/en/item/s-${draft(t).id}`); await c.close(); return r.status(); };
  const look = async () => { await p.waitForTimeout(1500); await p.evaluate(AXE); return { width: await p.evaluate(() => document.documentElement.scrollWidth), axe: (await p.evaluate(() => axe.run(document, { resultTypes: ['violations'] }))).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => [v.id, v.nodes.map((n) => [n.html.slice(0, 90), n.any[0]?.message.slice(0, 130)])]), issues: await p.getByTestId('issue').allInnerTexts() }; };
  await night('2026-12-28');
  await open('Contes'); await p.locator('#start').fill('2027-01-05T12:00'); await Promise.all([p.waitForNavigation(), p.getByRole('button', { name: 'Publish', exact: true }).click()]);
  // X1 the feed gets an address that does not answer; the town hall cancels both.
  src('b'); fail = true; list[0].title = 'CANCEL·LAT Contes'; list[1].title = 'CANCEL·LAT Circ'; for (const d of ['2026-12-29', '2026-12-30', '2027-01-05']) await night(d);
  await open('Contes'); const page = { status: draft('Contes').status, sentence: (await p.getByTestId('difference').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').slice(0, 170)), warnsThatItIsNotRead: await p.getByTestId('unread').count() };
  await p.goto(`${base}/en/admin`); say('X1 the new address does not answer, cancelled meanwhile; the morning of the event:', { family: { Contes: await family('Contes', '2027-01-05'), Circ: await family('Circ', '2027-01-05') }, page, dashboard: await p.getByTestId('source-status').allInnerTexts(), queue: await p.goto(`${base}/en/admin/queue`).then(() => p.locator('main').innerText()).then((x) => x.replace(/\s+/g, ' ').slice(0, 160)) });
  // X2 the new questions on a small phone.
  fail = false; list = [{ title: 'Contes', id: '1', tipus: 'Conferències' }, { title: 'Altre', id: '3', day: '20/02/2027' }]; await night('2026-12-29'); const small = {}; for (const t of ['Contes', 'Circ']) { await open(t); small[t] = await look(); } await p.screenshot({ path: `${dir}/x2.png`, fullPage: true }); say('X2 320 px:', small);
  // X3 a stranger.
  const out = await ctx('2026-12-29T09:00'), id = draft('Circ').id; say('X3 without the key:', { page: (await out.request.get(`${base}/en/admin/queue/${id}`)).status(), publish: (await out.request.post(`${base}/api/admin/draft`, { form: { lang: 'en', id, action: 'publish' }, maxRedirects: 0 })).status(), job: (await out.request.post(`${base}/api/gather`)).status(), item: await family('Circ', '2026-12-29') });
} catch (e) { console.log('PROBE STOPPED', e); process.exitCode = 1; } finally { await b.close(); process.kill(-srv.pid); feed.close(); }
