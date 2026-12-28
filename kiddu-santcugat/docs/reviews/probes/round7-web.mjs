// Round 7 probes W1-W6: the built site with the proposed settings. Needs `npm run build` and a store filled by the job
// from a saved copy of the feed (see the report). Local only.  node docs/reviews/probes/round7-web.mjs <store dir> <shots dir>
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const [store, shots] = process.argv.slice(2), port = 3207, base = `http://localhost:${port}`, KEY = 'local-probe-key';
const src = `${shots}/none.json`; fs.writeFileSync(src, JSON.stringify({ areas: { 'sant-cugat': [] } }));
const srv = spawn('npx', ['next', 'start', '-p', String(port)], { detached: true, stdio: 'ignore', env: { ...process.env, KIDDU_STORE_DIR: store, KIDDU_TEST_HOOKS: '1', KIDDU_ADMIN_KEY: KEY, KIDDU_SOURCES_PATH: src, KIDDU_SITE_OVERRIDES: JSON.stringify({ publishing: { auto_publish: true }, catalogue: { include_demo_data: false } }) } });
const say = (n, x) => console.log(n, typeof x === 'string' ? x : JSON.stringify(x));
const items = () => Object.values(JSON.parse(fs.readFileSync(`${store}/${encodeURIComponent('catalogue:items')}.json`, 'utf8')));
let b;
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${base}/api/health`)).status) break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const g = async (o = {}, q = '') => (await fetch(`${base}/api/gather${q}`, { method: 'POST', ...o })).status;
  say('W1 /api/gather:', { none: await g(), wrongKey: await g({ headers: { authorization: 'Bearer x' } }), emptyKey: await g({ headers: { authorization: 'Bearer ' } }), forgedCookie: await g({ headers: { cookie: `kiddu_admin=${'0'.repeat(64)}` } }), foreignOpenBack: await g({}, '?back=//evil.example'), GET: (await fetch(`${base}/api/gather`)).status, right: await g({ headers: { authorization: `Bearer ${KEY}` } }) });
  b = await chromium.launch();
  const at = (c, t) => c.addCookies([{ name: 'kiddu_now', value: t, url: base }, { name: 'kiddu_weather', value: 'dry', url: base }]);
  for (const [lang, scheme] of [['ca', 'light'], ['es', 'dark'], ['en', 'light']]) {
    const c = await b.newContext({ viewport: { width: 320, height: 640 }, colorScheme: scheme, isMobile: true, hasTouch: true }); await at(c, '2026-12-28T09:00');
    const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const row = {};
    for (const q of ['', '?when=today', '?when=weekend', '?when=today&indoor=1']) { await p.goto(`${base}/${lang}${q}`); await p.waitForTimeout(400); row[q || 'any'] = { cards: await p.getByTestId('item-card').count(), wide: await p.evaluate(() => document.documentElement.scrollWidth), pins: await p.getByTestId('pin').count(), demo: (await p.content()).includes('demoBanner":') && await p.getByText(/Demo data|Dades de demostració|Datos de demostración/).count() }; }
    await p.goto(`${base}/${lang}?when=today`); await p.screenshot({ path: `${shots}/home-${lang}.png` });
    const park = items().find((i) => i.publicSpace); await p.goto(`${base}/${lang}/item/${park.id}`);
    say(`W2 ${lang}`, { ...row, park: [await p.getByTestId('opening-hours').innerText(), await p.getByTestId('facilities').innerText()], wide: await p.evaluate(() => document.documentElement.scrollWidth), linksUnder24px: await p.locator('article a').evaluateAll((l) => l.map((a) => [a.textContent, Math.round(a.getBoundingClientRect().height)]).filter(([, h]) => h < 24)), axe: (await (async () => { await p.waitForTimeout(900); await p.evaluate(AXE); return p.evaluate(() => axe.run({ exclude: [['.leaflet-container']] }, { resultTypes: ['violations'] })); })()).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id), errs });
    await p.screenshot({ path: `${shots}/park-${lang}.png`, fullPage: true }); await c.close();
  }
  // W3: a plan with friends for an event that the town hall then cancels.
  const mum = await b.newContext(), friend = await b.newContext(); await at(mum, '2026-12-28T09:00'); await at(friend, '2026-12-29T09:00');
  const ev = items().find((i) => i.title.ca.startsWith("Cavalcada dels Reis d'Orient de Mira-sol"));
  const p = await mum.newPage(); await p.goto(`${base}/en/plan/new?item=${ev.id}`);
  say('W4 plan form for an event on', `${ev.start}: day proposed ${await p.locator('[name=date]').inputValue()}, time proposed ${await p.locator('[name=time]').inputValue()}`);
  await p.locator('[name=date]').selectOption('2027-01-05'); await p.locator('[name=time]').fill('18:00'); await p.locator('[name=name]').fill('Marta');
  await p.locator('main form button[type=submit], form.form button[type=submit]').first().click(); await p.waitForURL(/\/p\//);
  const plan = p.url().split('?')[0];
  const ed = await b.newContext(); await at(ed, '2026-12-29T05:23'); await ed.request.post(`${base}/api/admin/login`, { form: { key: KEY, lang: 'en' } });
  await ed.request.post(`${base}/api/admin/item`, { form: { lang: 'en', action: 'unpublish', id: ev.id } }); // same effect on the public item as the job's withdrawal
  const f = await friend.newPage(); await f.goto(plan);
  say('W3 the friend opens the plan after the event was withdrawn:', { text: (await f.locator('article').innerText()).replace(/\s+/g, ' ').slice(0, 260), itemLink: (await f.request.get(`${base}/en/item/${ev.id}`)).status() });
  await f.screenshot({ path: `${shots}/plan.png` });
  // W5: "Reject" from a queue page that was opened before the event published itself.
  const bad = items().find((i) => i.title.ca.startsWith('Nit de Reis'));
  const rj = await ed.request.post(`${base}/api/admin/draft`, { form: { lang: 'en', action: 'reject', reason: 'not for children', id: bad.id.slice(2) } });
  say('W5 after Reject:', { reply: rj.status(), draft: JSON.parse(fs.readFileSync(`${store}/${encodeURIComponent(`draft:${bad.id.slice(2)}`)}.json`, 'utf8')).status, publicPage: (await f.request.get(`${base}/en/item/${bad.id}`)).status(), queue: (await (await ed.request.get(`${base}/en/admin/queue?status=rejected`)).text()).includes('Never shown to families') });
  const x = await b.newContext({ viewport: { width: 390, height: 800 } }); await at(x, '2026-12-28T09:00'); const m = await x.newPage(); await m.goto(`${base}/ca`); await m.waitForTimeout(500);
  await m.screenshot({ path: `${shots}/map.png` });
} finally { await b?.close(); process.kill(-srv.pid); }
