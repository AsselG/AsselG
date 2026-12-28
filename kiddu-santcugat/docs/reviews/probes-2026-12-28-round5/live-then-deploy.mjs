// Round 5 probe: a family answers on the live version (0d72b38), then the new version is deployed on the same store.
// Start a local 0d72b38 server (OLD) and a local 586cc01 server (NEW) with the SAME KIDDU_STORE_DIR and admin key.
// Cookies do not depend on the port, so the phone keeps its cookie, as after a deploy.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [OLD, NEW] = process.argv.slice(2);
for (const u of [OLD, NEW]) if (!/^http:\/\/localhost:\d+$/.test(u ?? '')) throw new Error('two local servers: OLD NEW');
const browser = await chromium.launch();
const phone = async () => { const p = await (await browser.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true })).newPage(); p.setDefaultTimeout(8000); return p; };
const host = await phone();
const r = await host.request.post(`${OLD}/api/party`, { maxRedirects: 0, multipart: { lang: 'en', honoree: 'Laia', date: '2099-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nPasta', children: 'Pau\nJan' } });
const path = /(\/en\/party\/[\w-]+)\/host/.exec(r.headers()['location'])[1];
const row = async (base, child = 'Pau') => { await host.goto(`${base}${path}/host`); return (await host.locator(`[data-testid="host-guest"][data-child="${child}"]`).innerText()).replace(/\s*\n\s*/g, ' | ').replace(/\s+/g, ' '); };
const answer = async (p, base, child, f) => {
  await p.goto(base + path);
  if (child) await p.getByTestId('party-child').selectOption({ label: child });
  if (f.yes) await p.locator('input[name="status"][value="yes"]').check();
  if (f.food) await p.getByTestId('party-food').selectOption(f.food);
  for (const k of ['adults', 'parent']) if (f[k]) await p.locator(`input[name="${k}"]`).fill(f[k]);
  if (f.note) await p.getByTestId('party-note').fill(f.note);
  await p.getByTestId('party-send').click(); await p.getByTestId('party-thanks').waitFor();
};
const mum = await phone(), dad = await phone(), jan = await phone(), jan2 = await phone();
await answer(mum, OLD, 'Pau', { yes: 1, food: 'Pizza', adults: '2', parent: 'Marta', note: 'Nut allergy' });
console.log('answered on the live version      :', await row(OLD));
await answer(mum, OLD, null, { food: 'Pasta' });
console.log('same phone, new food, still live  :', await row(OLD));
await mum.goto(NEW + path);
console.log('same phone after the deploy, form : food', await mum.getByTestId('party-food').inputValue(), '| adults', JSON.stringify(await mum.locator('input[name="adults"]').inputValue()), '| note in page', (await mum.content()).includes('Nut allergy'), '| name in page', (await mum.content()).includes('Marta'));
await answer(mum, NEW, null, { food: 'Pizza' });
console.log('same phone, new food, new version :', await row(NEW));
await answer(jan, OLD, 'Jan', { yes: 1, food: 'Pizza', adults: '1', parent: 'Aina', note: 'Celiac' });
await answer(jan2, OLD, 'Jan', { yes: 1, food: 'Pizza', parent: 'Pol', note: 'Leaves at 19:00' });
console.log('LIVE: second parent writes a note :', await row(OLD, 'Jan'));
await browser.close();
