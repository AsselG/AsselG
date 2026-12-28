// Round 13 probes Y1-Y5: the review page of the built site. Needs `npm run build`. Local only.
// node docs/reviews/probes/round13-web.mjs <empty dir for store and shots>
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
  // Y1: the days of an event of several days, with and without the tick.
  const days = {}; const day = async (n, o, v, tick) => { await one(o); await fill(v); if (tick) await p.locator('input[name=endOk]').check(); await press('Publish'); days[n] = [answer(), pub('Contes').map((i) => `${i.start} to ${i.end}`)]; };
  const two = { to: '06/01/2027', hora: '22:00 - 01:00' };
  await day('start to the 4th, no tick', two, { start: '2027-01-04T22:00' }); await day('start to the 4th, tick', two, { start: '2027-01-04T22:00' }, true); await day('end to the 9th, no tick', two, { end: '2027-01-09T01:00' }); await day('only the clock', two, { start: '2027-01-05T21:00' }); await day('both days', two, { start: '2027-01-06T22:00', end: '2027-01-07T01:00' });
  await day('one day, start a week later, tick', { hora: '11:00 - 12:00' }, { start: '2027-01-12T11:00' }, true); await day('no end, new day', {}, { start: '2027-01-12T11:00' }); say('Y1', days);
  // Y2: places.
  const place = {}; const put = async (n, o, v, more) => { await one(o); await fill(v); if (more) await more(); await press('Publish'); place[n] = [answer(), pub('Contes').length ? await family() : 'not public']; };
  const rubi = { placeName: 'Teatre La Sala', lat: '41.4925', lng: '2.0325' };
  await put('name and point in Rubí, no town', {}, rubi); await put('... and the town', {}, { ...rubi, town: 'Rubí' }); await put('no point in the feed, a point typed', { x: '', y: '', lloc: 'Sala Nova' }, { lat: '41.4925', lng: '2.0325' }); await put('no point in the feed, nothing typed', { x: '', y: '', lloc: 'Sala Nova' }, {});
  await put('known place from the list', { lloc: 'Teatre de Rubí' }, {}, () => p.locator('#knownPlace').selectOption({ label: 'Teatre de la Unió' })); await put('no point in the feed, known place', { x: '', y: '', lloc: 'Sala Nova' }, {}, () => p.locator('#knownPlace').selectOption({ label: 'Teatre de la Unió' })); say('Y2', place);
  // Y3: long texts, untouched and typed; a price of the source above the limit.
  const long = 'Sala infantil de la Biblioteca Central Gabriel Ferrater, a la plaça de la Vila, edifici nou', texts = {};
  await one({ lloc: long, title: `Contes ${'molt '.repeat(28)}llargs` }); await press('Publish'); let L = draft('Contes').item; texts.untouched = [answer(), L.placeName === long, L.title.ca.length, s.feed[0].title.length];
  for (const [f, v] of Object.entries({ title: 'x'.repeat(121), summary: 'x'.repeat(301), placeName: 'x'.repeat(81), address: 'x'.repeat(121), town: 'x'.repeat(61), bookingUrl: `https://example.org/${'x'.repeat(300)}` })) { await one({}); await fill({ [f]: v }); await press('Publish'); texts[f] = [answer(), pub('Contes').length]; }
  await one({ desc: 'Preu: 600 €' }); await nv(); await press('Publish'); texts['price 600 in the feed, untouched'] = [answer(), pub('Contes').length]; say('Y3', texts);
  // Y4: the new messages on a small phone; a stranger.
  await one({ to: '06/01/2027' }); const id = draft('Contes').id, small = {};
  for (const colorScheme of ['light', 'dark']) { const c = await ctx('2026-12-28T09:00', { ...phone, colorScheme }); await login(c); const q = await c.newPage(); for (const e of ['long', 'end', 'point', 'value']) { await q.goto(`${base}/en/admin/queue/${id}?error=${e}`); small[`${colorScheme} ${e}`] = await look(q); } if (colorScheme === 'light') await q.screenshot({ path: `${dir}/y4.png`, fullPage: true }); }
  const out = await ctx('2026-12-28T09:00'), codes = { page: (await out.request.get(`${base}/en/admin/queue/${id}`)).status() }; for (const a of ['publish', 'save', 'reject']) codes[a] = (await out.request.post(`${base}/api/admin/draft`, { form: { lang: 'en', id, action: a, reason: 'x' }, maxRedirects: 0 })).status(); codes.job = (await out.request.post(`${base}/api/gather`)).status(); say('Y4', { small, codes });
  // Y5: a second feed in the file: what the dashboard says.
  const cfg = JSON.parse(fs.readFileSync(`${dir}/today.json`, 'utf8')); cfg.areas['sant-cugat'].push({ ...cfg.areas['sant-cugat'][0], id: 'second', name: 'Second feed', url: cfg.areas['sant-cugat'][0].url.replace(/a$/, 'b') }); fs.writeFileSync(`${dir}/today.json`, JSON.stringify(cfg)); await job('2026-12-29'); await p.goto(`${base}/en/admin`); say('Y5 dashboard:', (await p.locator('body').innerText()).split('\n').filter((x) => /Second feed|one feed|not read/.test(x)));
};
try { await site(3233, 'today', false, today); } catch (e) { console.log('PROBE STOPPED', e); process.exitCode = 1; } finally { await b.close(); }
