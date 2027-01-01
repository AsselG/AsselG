// Photographs the real app for the demo video: node scripts/demo-video/capture.mjs <site> <out folder>
// Run it only against a local server with its own store (KIDDU_STORE_DIR): it makes an invented plan and an invented birthday. Never the live site.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [site, out] = process.argv.slice(2);
if (!/^http:\/\/localhost:\d+$/.test(site ?? '')) throw new Error('only a local server: http://localhost:<port>');
const proxy = process.env.HTTPS_PROXY; // map pictures
const browser = await chromium.launch({ args: proxy ? [`--proxy-server=${proxy}`, '--proxy-bypass-list=localhost'] : [] });
const EVENT = process.env.EVENT ?? 'Billy'; // part of the title of a real event this weekend
const note = { ca: 'Porto berenar per a tothom', es: 'Llevo merienda para todos', en: 'I’ll bring snacks for everyone' };
const party = {
  ca: { venue: 'Parc Central', message: 'Porteu roba còmoda!', menu: ['Pizza', 'Pasta'] },
  es: { venue: 'Parc Central', message: '¡Traed ropa cómoda!', menu: ['Pizza', 'Pasta'] },
  en: { venue: 'Parc Central', message: 'Comfy clothes, please!', menu: ['Pizza', 'Pasta'] },
};
const KIDS = ['Ona', 'Biel', 'Martina', 'Pau', 'Jana', 'Leo'];

async function one(lang) {
  const dir = `${out}/${lang}`, spots = {}; mkdirSync(dir, { recursive: true });
  const phone = async () => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light', locale: lang })).newPage(); p.setDefaultTimeout(8000); return p; };
  const go = (p, url) => p.goto(new URL(url, site).href, { waitUntil: 'networkidle' });
  /** The whole page without the two bars, and where the things to tap are. */
  const shoot = async (p, name, taps = {}, height = 1900) => {
    await p.addStyleTag({ content: '.mainnav{display:none!important}.topbar{position:static!important;visibility:hidden}*{caret-color:transparent!important}' });
    await p.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); }); await p.waitForTimeout(500);
    const all = await p.evaluate(() => document.documentElement.scrollHeight);
    await p.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 92, fullPage: true, clip: { x: 0, y: 0, width: 390, height: Math.min(all, height) } });
    spots[name] = { height: Math.min(all, height) };
    for (const [k, l] of Object.entries(taps)) { const b = await l.first().boundingBox(); if (!b) throw new Error(`${name}: ${k} is not there`); spots[name][k] = [b.x, b.y, b.width, b.height].map(Math.round); }
  };
  const me = await phone();
  await go(me, `/${lang}?when=any`);
  await me.locator('.topbar').screenshot({ path: `${dir}/topbar.png` }); await me.locator('.mainnav').screenshot({ path: `${dir}/nav.png` });
  spots.nav = await me.locator('.mainnav').boundingBox(); spots.topbar = await me.locator('.topbar').boundingBox();
  await shoot(me, 'any', { weekend: me.locator('[data-when="weekend"]'), map: me.locator('.leaflet-container') }, 1400);
  await go(me, `/${lang}?when=weekend`);
  const card = me.locator('a[href*="/item/"]').filter({ hasText: EVENT }), href = await card.first().getAttribute('href');
  await shoot(me, 'weekend', { map: me.locator('.leaflet-container'), card }, 3900);
  await go(me, href); await shoot(me, 'item', { plan: me.locator('a[href*="/plan/new"]') });
  await go(me, await me.locator('a[href*="/plan/new"]').first().getAttribute('href'));
  await me.locator('[name=name]').fill('Marta'); await me.locator('[name=note]').fill(note[lang]);
  await me.locator('form:has([name=note]) button[type=submit]').click(); await me.waitForURL(/\/p\//);
  const plan = me.url().split('?')[0];
  for (const [name, status] of [['Jordi', 'going'], ['Aina', 'going'], ['Laura', 'maybe']]) {
    const f = await phone(); await go(f, plan); await f.locator('[name=name]').fill(name);
    await f.locator(`button[name=status][value=${status}]`).click();
    await f.waitForLoadState('networkidle'); await f.context().close();
  }
  await go(me, plan); await shoot(me, 'plan', { going: me.getByTestId('going-count'), list: me.getByTestId('rsvp-list') });

  const host = await phone(), d = party[lang];
  await go(host, `/${lang}/create/birthday`);
  for (const [k, v] of Object.entries({ honoree: 'Nil', age: '6', date: '2027-01-23', time: '11:00', end: '13:00', venue: d.venue, menu: d.menu.join('\n'), children: KIDS.join('\n'), message: d.message, hostName: 'Marta' })) await host.locator(`[name=${k}]`).fill(v);
  await host.locator('form:has([name=honoree]) button[type=submit]').last().click(); await host.waitForURL(/\/host/);
  const link = new URL(await host.getByTestId('party-link').inputValue()).pathname, hostUrl = host.url();
  for (const [i, kid] of KIDS.slice(1, 5).entries()) {
    const g = await phone(); await go(g, link);
    await g.getByTestId('party-child').selectOption({ label: kid }); await g.locator(`input[name=status][value=${i === 3 ? 'no' : 'yes'}]`).check({ force: true });
    if (i !== 3) await g.getByTestId('party-food').selectOption(d.menu[i % 2]);
    await g.getByTestId('party-send').click(); await g.waitForLoadState('networkidle'); await g.context().close();
  }
  const ona = await phone(); await go(ona, link);
  const taps = { child: ona.getByTestId('party-child'), yes: ona.locator('label:has(input[name=status][value=yes])'), send: ona.getByTestId('party-send') };
  await shoot(ona, 'invite', { child: taps.child, card: ona.getByTestId('invite-card') });
  await ona.getByTestId('party-child').selectOption({ label: 'Ona' }); await ona.locator('input[name=status][value=yes]').check({ force: true }); await ona.getByTestId('party-food').selectOption('Pizza');
  await shoot(ona, 'answer', { ...taps, food: ona.getByTestId('party-food') });
  await ona.getByTestId('party-send').click(); await ona.waitForLoadState('networkidle');
  await go(host, hostUrl); await shoot(host, 'host', { answers: host.getByTestId('party-answers') }, 2600);
  writeFileSync(`${dir}/spots.json`, JSON.stringify(spots, null, 1)); console.log(lang, JSON.stringify(spots));
}
await Promise.all((process.env.LANGS ?? 'ca,es,en').split(',').map(one));
await browser.close();
