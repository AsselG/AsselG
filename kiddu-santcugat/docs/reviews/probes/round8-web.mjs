// Round 8 probes W1-W5: the built site, driven through its own pages and routes. Needs `npm run build`. Local only.
// node docs/reviews/probes/round8-web.mjs <empty dir for store and shots> <kids.xml> <town.xml>   (saved copies of the town hall's two feeds)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
const [dir, kidsFile, townFile] = process.argv.slice(2), KEY = 'local-probe-key';
const AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const say = (n, x) => console.log(`\n${n}\n  `, typeof x === 'string' ? x : JSON.stringify(x));
let A = [], real = false;
const rss = (l) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi></datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[Plaça Barcelona]]></lloc><x>2,0823</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const feed = http.createServer((q, r) => { if (q.url === '/robots.txt') return r.end(''); r.setHeader('content-type', 'text/xml'); r.end(real ? fs.readFileSync(q.url === '/a' ? kidsFile : townFile) : q.url === '/a' ? rss(A) : rss([{ title: 'Reis', id: 'r', day: '05/01/2027' }])); });
await new Promise((ok) => feed.listen(0, ok));
const at = `http://localhost:${feed.address().port}`;
const words = { titles_with: ['famili', 'infant', 'infantil', 'nens', 'canalla', 'titelles', 'contes', 'reis', 'patge', 'patgessa', 'fanalets', 'trenet', 'cinema de nadal', 'una hora de magia'], titles_without: ['va x tu', 'va per tu', 'joves', 'adults', 'sorteig', 'conferencia', 'xerrada'] };
fs.writeFileSync(`${dir}/sources.json`, JSON.stringify({ areas: { 'sant-cugat': [{ id: 'a', type: 'rss', url: `${at}/a`, enabled: true }, { id: 'b', type: 'rss', url: `${at}/b`, enabled: true, ...words }] } }));
const b = await chromium.launch(), servers = [];
const start = async (port, name, auto) => {
  const store = `${dir}/${name}`, base = `http://localhost:${port}`;
  const p = spawn('npx', ['next', 'start', '-p', String(port)], { detached: true, stdio: 'ignore', env: { ...process.env, KIDDU_STORE_DIR: store, KIDDU_TEST_HOOKS: '1', KIDDU_ADMIN_KEY: KEY, KIDDU_SOURCES_PATH: `${dir}/sources.json`, KIDDU_SITE_OVERRIDES: JSON.stringify({ publishing: { auto_publish: auto }, catalogue: { include_demo_data: !auto }, pipeline: { request_delay_ms: 0 } }) } });
  servers.push(p);
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`${base}/api/health`)).status) break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  const docs = (p) => fs.readdirSync(store).filter((f) => f.startsWith(encodeURIComponent(p))).map((f) => JSON.parse(fs.readFileSync(`${store}/${f}`, 'utf8')));
  const ctx = async (now, o = {}) => { const c = await b.newContext(o); await c.addCookies([{ name: 'kiddu_now', value: now, url: base }]); return c; };
  return { base, ctx, items: () => Object.values(docs('catalogue:items')[0] ?? {}), draft: (t) => docs('draft:').find((d) => d.item.title.ca.includes(t)),
    job: async (day) => (await (await ctx(`${day}T05:23`)).request.post(`${base}/api/gather?type=rss`, { headers: { authorization: `Bearer ${KEY}` } })).json() };
};
try {
  const sites = [['today', false], ['proposed', true]];
  for (const [n, [name, auto]] of sites.entries()) {
    const s = await start(3208 + n, name, auto); real = false;
    // W1, W2: the editor's page stays open while the job runs.
    const t = 'Contes de mitja tarda';
    for (const [w, change] of [['W1 the town hall moves it from 11:00 to 17:00', { hora: '17:00' }], ['W2 the town hall adds "Avís: L\'acte s\'anul·la!"', { desc: "Avís (28/12/2026): L'acte s'anul·la!" }]]) {
      const title = `${t} ${n}${w.slice(0, 2)}`; A = [{ title, id: `${n}${w}`, desc: auto ? 'Avís (20/12/2026): canvi de lloc' : '' }]; // with auto-publish the event is in the queue because of a first notice
      if (auto && change.desc) A[0].desc = '', A[0].hora = ''; // ...or because the time was missing
      await s.job('2026-12-27');
      const ed = await s.ctx('2026-12-27T20:00'); await ed.request.post(`${s.base}/api/admin/login`, { form: { key: KEY, lang: 'en' } });
      const p = await ed.newPage(); await p.goto(`${s.base}/en/admin/queue/${s.draft(title).id}`);
      const shown = await p.locator('#start').inputValue(), notes = await p.getByTestId('issue').allInnerTexts();
      Object.assign(A[0], change, auto && change.desc ? { hora: '11:00' } : {}); await s.job('2026-12-28');
      await ed.addCookies([{ name: 'kiddu_now', value: '2026-12-28T09:00', url: s.base }]);
      if (auto && change.desc) await p.locator('#start').fill('2027-01-05T11:00');
      await p.getByRole('button', { name: 'Publish' }).click(); await p.waitForLoadState(); const lands = new URL(p.url()).pathname + new URL(p.url()).search;
      const pub = () => s.items().filter((i) => i.title.ca === title).map((i) => `${i.start}, checked ${i.lastChecked}`);
      const right = pub(); await s.job('2026-12-29'); await s.job('2027-01-05'); const d = s.draft(title);
      const fam = await (await s.ctx('2027-01-05T09:00')).newPage(); const id = s.items().find((i) => i.title.ca === title)?.id;
      if (id) await fam.goto(`${s.base}/en/item/${id}`);
      say(`${w}, config "${name}"`, { formShown: shown, formNotes: notes, editorLandsOn: lands, publicAtOnce: right, publicOnTheDay: pub(), issues: d.issues, feedNow: d.sources[0].excerpt.replace(/\n+/g, ' / '), parentSees: id ? (await fam.locator('article').innerText()).replace(/\s+/g, ' ').slice(0, 230) : 'nothing' });
    }
    if (!auto) continue;
    // W3: a plan form left open, for an event that is over.
    A = [{ title: 'Circ', id: 'c', day: '29/12/2026' }]; await s.job('2026-12-28'); const circ = s.items().find((i) => i.title.ca === 'Circ');
    const late = await (await s.ctx('2026-12-30T09:00')).newPage(); await late.goto(`${s.base}/en/item/${circ.id}`); const btn = await late.getByTestId('plan-with-friends').count();
    await late.goto(`${s.base}/en/plan/new?item=${circ.id}`); const f = [await late.locator('#day').inputValue(), await late.locator('#time').inputValue(), await late.locator('#day option').count()];
    await late.locator('#name').fill('Marta'); await late.getByRole('button', { name: 'Create plan' }).click(); await late.waitForURL(/\/p\//);
    say('W3 event of 29 December, plan made on the 30th from its form address:', { buttonOnEventPage: btn, form: f, plan: (await late.locator('article').innerText()).replace(/\s+/g, ' ').slice(0, 160) });
    // W4: a plan, then the event is cancelled, on a 320 px phone in three languages.
    A = [{ title: 'Titelles al parc', id: 't' }]; await s.job('2026-12-28'); const tit = s.items().find((i) => i.title.ca === 'Titelles al parc');
    const mum = await (await s.ctx('2026-12-28T09:00')).newPage(); await mum.goto(`${s.base}/en/plan/new?item=${tit.id}`); const own = [await mum.locator('#day').inputValue(), await mum.locator('#time').inputValue()];
    await mum.locator('#name').fill('Marta'); await mum.getByRole('button', { name: 'Create plan' }).click(); await mum.waitForURL(/\/p\//); const plan = mum.url().split('?')[0].replace('/en/', '/LL/');
    A = [{ title: 'CANCEL·LAT Titelles al parc', id: 't' }]; await s.job('2026-12-29'); real = true; await s.job('2026-12-29');
    for (const [lang, colorScheme] of [['ca', 'dark'], ['es', 'light'], ['en', 'light']]) {
      const c = await s.ctx('2026-12-29T09:00', { viewport: { width: 320, height: 640 }, colorScheme, isMobile: true, hasTouch: true }), p = await c.newPage();
      const look = async () => { await p.waitForTimeout(500); await p.evaluate(AXE); return { wide: await p.evaluate(() => document.documentElement.scrollWidth), axe: (await p.evaluate(() => axe.run(document, { resultTypes: ['violations'] }))).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id), small: await p.locator('main button:visible, main .btn:visible').evaluateAll((l) => l.map((e) => [e.textContent, Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44)) }; };
      await p.goto(plan.replace('/LL/', `/${lang}/`)); const warn = await p.getByTestId('plan-item-gone').innerText(), a = await look(); await p.screenshot({ path: `${dir}/plan-${lang}.png` });
      const r = await p.goto(`${s.base}/${lang}/item/${tit.id}`), g = await look(); await p.screenshot({ path: `${dir}/gone-${lang}.png` });
      await p.goto(`${s.base}/${lang}`); await p.waitForSelector('.leaflet-marker-icon'); const m = await look();
      const group = p.getByTestId('pin-group').first(), info = { groups: await p.getByTestId('pin-group').allInnerTexts(), label: await group.getAttribute('aria-label'), box: await group.boundingBox(), single: await p.getByTestId('pin').count() };
      await p.locator('.leaflet-container').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${dir}/map-${lang}.png` });
      await group.click({ force: true }); await p.waitForTimeout(900); info.afterTap = { groups: await p.getByTestId('pin-group').count(), pins: await p.getByTestId('pin').count() }; await p.screenshot({ path: `${dir}/map-in-${lang}.png` });
      say(`W4 ${lang}`, { form: own, warn, plan: a, gone: [r.status(), g], home: m, map: info });
    }
    say('W5 real agenda, proposed settings:', { public: s.items().length, starts: [...new Set(s.items().map((i) => i.start.slice(11)))].sort() });
  }
} finally { await b.close(); for (const p of servers) process.kill(-p.pid); feed.close(); }
