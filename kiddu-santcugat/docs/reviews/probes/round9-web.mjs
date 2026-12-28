// Round 9 probes W1-W7: the built site through its own pages and routes. Needs `npm run build`. Local only.
// node docs/reviews/probes/round9-web.mjs <empty dir for store and shots> <kids.xml> <town.xml>   (saved copies of the town hall's two feeds)
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
const [dir, kidsFile, townFile] = process.argv.slice(2), KEY = 'local-probe-key';
const AXE = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const say = (n, x) => console.log(`\n${n}\n  `, typeof x === 'string' ? x : JSON.stringify(x));
const rss = (l) => `<rss><channel>${l.map((e) => `<item><title><![CDATA[${e.title}]]></title><guid>${e.id}</guid><link>https://example.org/x</link><description><![CDATA[${e.desc ?? ''}]]></description><datainici>${e.day ?? '05/01/2027'}</datainici><datafi></datafi><hora>${e.hora ?? '11:00'}</hora><lloc><![CDATA[Plaça Barcelona]]></lloc><x>2,0823</x><y>41,469</y></item>`).join('')}</channel></rss>`;
const b = await chromium.launch();
async function site(port, name, auto) {
  let A = [], real = false; const errs = [];
  const feed = http.createServer((q, r) => { if (q.url === '/robots.txt') return r.end(''); r.setHeader('content-type', 'text/xml'); r.end(real ? fs.readFileSync(q.url === '/a' ? kidsFile : townFile) : rss(q.url === '/a' ? A : [{ title: 'Reis', id: 'r', day: '20/02/2027' }])); });
  await new Promise((ok) => feed.listen(0, ok)); const at = `http://localhost:${feed.address().port}`;
  const words = { titles_with: ['famili', 'infant', 'infantil', 'nens', 'canalla', 'titelles', 'contes', 'reis', 'patge', 'patgessa', 'fanalets', 'trenet', 'cinema de nadal', 'una hora de magia'], titles_without: ['va x tu', 'va per tu', 'joves', 'adults', 'sorteig', 'conferencia', 'xerrada'] };
  fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify({ areas: { 'sant-cugat': [{ id: 'a', type: 'rss', url: `${at}/a`, enabled: true }, ...(auto ? [{ id: 'b', type: 'rss', url: `${at}/b`, enabled: true, ...words }] : [])] } }));
  const store = `${dir}/${name}`, base = `http://localhost:${port}`;
  const srv = spawn('npx', ['next', 'start', '-p', String(port)], { detached: true, stdio: 'ignore', env: { ...process.env, KIDDU_STORE_DIR: store, KIDDU_TEST_HOOKS: '1', KIDDU_ADMIN_KEY: KEY, KIDDU_SOURCES_PATH: `${dir}/${name}.json`, KIDDU_SITE_OVERRIDES: JSON.stringify({ publishing: { auto_publish: auto }, catalogue: { include_demo_data: !auto }, pipeline: { request_delay_ms: 0 } }) } });
  try {
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`${base}/api/health`)).status) break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    const docs = (p) => fs.readdirSync(store).filter((f) => f.endsWith('.json') && f.startsWith(encodeURIComponent(p))).map((f) => JSON.parse(fs.readFileSync(`${store}/${f}`, 'utf8')));
    const ctx = async (now, o = {}) => { const c = await b.newContext(o); await c.addCookies([{ name: 'kiddu_now', value: now, url: base }]); return c; };
    const pub = (t) => Object.values(docs('catalogue:items')[0] ?? {}).filter((i) => i.title.ca.includes(t)).map((i) => i.start), draft = (t) => docs('draft:').find((d) => d.item.title.ca.includes(t));
    const jobs = await ctx('2026-12-27T05:23'), job = async (day) => { await jobs.addCookies([{ name: 'kiddu_now', value: `${day}T05:23`, url: base }]); return (await jobs.request.post(`${base}/api/gather?type=rss`, { headers: { authorization: `Bearer ${KEY}` } })).json(); };
    const ed = await ctx('2026-12-27T20:00'); await ed.request.post(`${base}/api/admin/login`, { form: { key: KEY, lang: 'en' } });
    const when = (now) => ed.addCookies([{ name: 'kiddu_now', value: now, url: base }]);
    const p = await ed.newPage(), open = (t) => p.goto(`${base}/en/admin/queue/${draft(t).id}`);
    const press = async (n) => { await Promise.all([p.waitForNavigation(), p.getByRole('button', { name: n, exact: true }).click()]); };
    const alert = async () => (await p.getByTestId('admin-error').count()) ? p.getByTestId('admin-error').innerText() : null;
    const page = async () => ({ alert: await alert(), note: await p.getByTestId('issue').allInnerTexts(), startField: await p.locator('#start').inputValue(), sourceText: (await p.getByTestId('source-text').first().innerText()).replace(/\n+/g, ' / ').slice(0, 60), box: await p.getByLabel(/I checked/).count() });

    // W1: "Save draft" in the evening, the page stays open; the town hall moves it from 11:00 to 17:00; Publish the next morning, twice.
    A = [{ title: 'Contes', id: '1', hora: auto ? 'tarda' : '11:00' }, { title: 'Altre', id: 'z', day: '20/02/2027' }]; await job('2026-12-27');
    await open('Contes'); await p.locator('#start').fill('2027-01-05T11:00'); await press('Save draft');
    A[0].hora = '17:00'; await job('2026-12-28'); await when('2026-12-28T09:00');
    await press('Publish'); const first = await page(), nothing = pub('Contes'); await p.screenshot({ path: `${dir}/${name}-changed.png` });
    await press('Publish'); const lands = new URL(p.url()).pathname; await job('2026-12-29'); await job('2027-01-05');
    const fam = await (await ctx('2027-01-05T09:00')).newPage(); await fam.goto(`${base}/en/item/s-${draft('Contes').id}`);
    say(`W1 ${name}: the first Publish answers`, first); say(`W1 ${name}: after pressing Publish again`, { publicAfterFirst: nothing, lands, publicOnTheDay: pub('Contes'), feed: '17:00', status: draft('Contes').status, parentSees: (await fam.locator('article').innerText()).replace(/\s+/g, ' ').slice(0, 170) });

    // W2: published by the editor, then moved; the editor comes fresh from the queue.
    await when('2026-12-28T09:00'); A = [{ title: 'Titelles', id: '2' }, A[1]]; await job('2026-12-28'); await open('Titelles'); if (draft('Titelles').status === 'pending') await press('Publish'); else { await press('Publish'); }
    A[0].hora = '17:00'; await job('2026-12-29'); await when('2026-12-29T09:00'); await p.goto(`${base}/en/admin/queue`); const card = (await p.locator('[data-title="Titelles"]').innerText()).replace(/\s+/g, ' ');
    await open('Titelles'); const w2 = await page(); await press('Publish'); await job('2026-12-30'); say(`W2 ${name}: moved to 17:00 after publishing; queue card, page, then Publish without typing`, { card, page: w2, public: pub('Titelles') });

    // W3: a mistake noticed after publishing: Back, correct, "Save draft".
    A.push({ title: 'Circ', id: '3' }); await job('2026-12-30'); await open('Circ'); await press('Publish'); await p.goBack(); await p.locator('#start').fill('2027-01-05T18:00'); await press('Save draft'); const back = await alert(); await p.locator('#start').fill('2027-01-05T18:00'); await press('Save draft'); await job('2026-12-31');
    say(`W3 ${name}: a published event corrected to 18:00 with Back and "Save draft"`, { firstTry: back, ...(await page()), draftSays: draft('Circ').item.start, public: pub('Circ') });

    // W4: cancelled: can the editor find it, confirm it, take it off, and are they warned the next time?
    A = A.map((e) => (e.title === 'Circ' ? { ...e, title: 'CANCEL·LAT Circ' } : e)); await job('2027-01-01'); const id = draft('Circ').id, listed = [];
    for (const q of ['', '?status=rejected', '/../items']) { await p.goto(`${base}/en/admin/queue${q}`); listed.push(await p.locator(`a[href*="${id}"]`).count()); }
    await open('Circ'); const before = await page(); await press('Publish'); const refused = [await alert(), pub('Circ')]; await p.getByLabel(/I checked/).check(); await press('Publish'); const confirmed = pub('Circ'); await job('2027-01-02'); const stays = pub('Circ');
    await p.goto(`${base}/en/admin/items`); await p.locator('[data-title="Circ"]').getByRole('button').click(); await p.waitForLoadState(); await job('2027-01-03'); await open('Circ'); const again = await page(); await press('Publish');
    say(`W4 ${name}`, { linksInQueueRejectedPublished: listed, boxShown: before.box, refused, confirmed, stays, afterTakingOff: { note: again.note, box: again.box }, publicAgain: pub('Circ') });

    // W5: strangers and forged forms.
    const out = await ctx('2027-01-03T09:00'), send = (c, form) => c.request.post(`${base}/api/admin/draft`, { form: { lang: 'en', id, ...form }, maxRedirects: 0 }), t0 = JSON.stringify(draft('Circ'));
    const noKey = [(await send(out, { action: 'publish' })).status(), (await send(out, { action: 'reject', reason: 'x' })).status(), (await out.request.post(`${base}/api/gather`)).status(), (await out.request.get(`${base}/en/admin/queue/${id}`)).status()];
    const noSeen = (await send(ed, { action: 'publish', start: '2027-01-05T03:00' })).headers().location; await p.goto(`${base}/en/admin/queue/${id}?error=changed&was=${encodeURIComponent('<img src=x onerror=window.pwn=1>')}`);
    say(`W5 ${name}`, { noKey, noSeen, unchanged: t0 === JSON.stringify(draft('Circ')), scriptRan: !!(await p.evaluate(() => window.pwn)) });

    // W6: an event that is over: the page and the server, on a 320 px phone in three languages.
    const look = async (q) => { await q.waitForTimeout(400); await q.evaluate(AXE); return { wide: await q.evaluate(() => document.documentElement.scrollWidth), axe: (await q.evaluate(() => axe.run(document, { resultTypes: ['violations'] }))).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id) }; };
    const phone = { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }, over = `s-${draft('Titelles').id}`, w6 = {};
    const open0 = await (await ctx('2027-01-05T09:00')).newPage(); await open0.goto(`${base}/ca/plan/new?item=${over}`); await open0.locator('#name').fill('Marta'); await open0.context().addCookies([{ name: 'kiddu_now', value: '2027-01-06T09:00', url: base }]);
    await open0.getByRole('button', { name: 'Crear' }).click(); await open0.waitForLoadState(); w6.formLeftOpenOvernight = [new URL(open0.url()).pathname, docs('plan:').length];
    for (const lang of ['ca', 'es', 'en']) { const q = await (await ctx('2027-01-06T09:00', { ...phone, colorScheme: lang === 'ca' ? 'dark' : 'light' })).newPage(); await q.goto(`${base}/${lang}/plan/new?item=${over}`); w6[lang] = [await q.getByTestId('plan-over').innerText(), await q.getByRole('button', { name: /crea/i }).count(), await look(q)]; }
    say(`W6 ${name}`, w6);
    // W8: the review page with the box, on a 320 px phone.
    A = A.map((e) => (e.title === 'Titelles' ? { ...e, day: '20/01/2027' } : e)); await job('2027-01-04'); A = A.map((e) => (e.title === 'Titelles' ? { ...e, title: 'CANCEL·LAT Titelles' } : e)); await job('2027-01-04');
    const sm = await ctx('2027-01-04T09:00', phone); await sm.request.post(`${base}/api/admin/login`, { form: { key: KEY, lang: 'en' } }); const s8 = await sm.newPage(); await s8.goto(`${base}/en/admin/queue/${draft('Titelles').id}?error=cancelled`);
    say(`W8 ${name}: review page at 320 px`, { ...(await look(s8)), boxLine: await s8.locator('label', { hasText: 'I checked' }).boundingBox() });
    if (!auto) return;

    // W7: the real agenda on a 320 px phone: number pins.
    real = true; await job('2026-12-28'); const q = await (await ctx('2026-12-28T09:00', phone)).newPage(); q.on('pageerror', (e) => errs.push(String(e))); await q.goto(`${base}/ca`); await q.waitForSelector('.leaflet-marker-icon');
    const boxes = await q.getByTestId('pin-group').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, r.width, r.height]; })), l = await look(q);
    const single0 = await q.getByTestId('pin').count(); await q.locator('.leaflet-container').scrollIntoViewIfNeeded(); await q.waitForTimeout(300); const hidden = await q.getByTestId('pin-group').evaluateAll((l) => l.filter((e) => { const r = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(r.x + 22, r.y + 22)); }).map((e) => e.textContent)); await q.screenshot({ path: `${dir}/map.png` });
    const big = await q.getByTestId('pin-group').evaluateAll((l) => l.map((e) => +e.textContent).reduce((m, n, i, a) => (n > a[m] ? i : m), 0)); const r = await q.getByTestId('pin-group').nth(big).boundingBox(); await q.touchscreen.tap(r.x + 3, r.y + 22); await q.waitForTimeout(900);
    say('W7 the real agenda, home page', { ...l, boxes, centreCovered: hidden, single0, tapOnTheEdge: { groups: await q.getByTestId('pin-group').count(), pins: await q.getByTestId('pin').count() }, errs });
  } finally { process.kill(-srv.pid); feed.close(); }
}
try { for (const r of await Promise.allSettled([site(3211, 'today', false), site(3212, 'proposed', true)])) if (r.status === 'rejected') { console.log('PROBE STOPPED', r.reason); process.exitCode = 1; } } finally { await b.close(); }
