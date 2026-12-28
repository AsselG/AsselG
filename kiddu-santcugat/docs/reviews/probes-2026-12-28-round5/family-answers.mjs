// Round 5 probe. Local only: BASE must be a local server with its own KIDDU_STORE_DIR.
// node docs/reviews/probes-2026-12-28-round5/family-answers.mjs http://localhost:3200
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.argv[2] ?? 'http://localhost:3200';
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(BASE)) throw new Error('local servers only');
const browser = await chromium.launch();
const phone = async (o = {}) => { const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, ...o }); const p = await c.newPage(); p.setDefaultTimeout(8000); return p; };
const say = (...a) => console.log(...a);

async function newParty() {
  const host = await phone();
  const r = await host.request.post('/api/party', { maxRedirects: 0, multipart: { lang: 'en', honoree: 'Laia', date: '2099-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nPasta', children: 'Pau\nJan' } });
  const path = /(\/en\/party\/[\w-]+)\/host/.exec(r.headers()['location'])[1];
  const row = async (child = 'Pau') => { await host.goto(`${path}/host`); return (await host.locator(`[data-testid="host-guest"][data-child="${child}"]`).innerText()).replace(/\s*\n\s*/g, ' | ').replace(/\s+/g, ' '); };
  return { path, id: path.split('/').pop(), row };
}
async function open(p, party, child = 'Pau') { await p.goto(party.path); await p.getByTestId('party-child').selectOption({ label: child }); }
async function send(p) { await p.getByTestId('party-send').click(); await p.getByTestId('party-thanks').waitFor(); }
async function mumAnswers(p, party) {
  await open(p, party);
  await p.locator('input[name="status"][value="yes"]').check();
  await p.getByTestId('party-food').selectOption('Pizza');
  await p.locator('input[name="adults"]').fill('2');
  await p.locator('input[name="parent"]').fill('Marta');
  await p.getByTestId('party-note').fill('Nut allergy');
  await send(p);
}

const probes = {
  async 'A. second parent, own phone, first visit, does not touch "Adults staying"'() {
    const party = await newParty(), mum = await phone(), dad = await phone();
    await mumAnswers(mum, party);
    say('  host before :', await party.row());
    await open(dad, party);
    say('  dad sees    : adults field =', JSON.stringify(await dad.locator('input[name="adults"]').inputValue()), '| "keep the number" help shown:', await dad.getByTestId('party-adults-keep').count());
    await dad.locator('input[name="status"][value="yes"]').check();
    await dad.getByTestId('party-food').selectOption('Pasta');
    await send(dad);
    say('  host after  :', await party.row());
  },
  async 'B. stranger with the link reads the number of adults'() {
    const party = await newParty(), mum = await phone(), stranger = await phone();
    await mumAnswers(mum, party);
    await stranger.goto(party.path);
    const gid = await stranger.locator('select[name="guest"] option', { hasText: 'Pau' }).getAttribute('value');
    await stranger.goto(`${party.path}?g=${gid}`);
    say('  before answering: adults field =', JSON.stringify(await stranger.locator('input[name="adults"]').inputValue()));
    await send(stranger); // nothing typed: the form is already filled with what is public
    say('  after one tap   : adults field =', JSON.stringify(await stranger.locator('input[name="adults"]').inputValue()));
    const html = await stranger.content();
    say('  note / name in the page:', html.includes('Nut allergy'), html.includes('Marta'));
    say('  host now    :', await party.row());
  },
  async 'C. family from the live version comes back on the same phone and changes the food'() {
    const party = await newParty(), mum = await phone();
    await mumAnswers(mum, party);
    const name = `kiddu_party_${party.id}`, c = (await mum.context().cookies()).find((x) => x.name === name);
    await mum.context().addCookies([{ name, value: `${c.value.split('.')[0]}.${'A'.repeat(43)}`, url: BASE }]); // a v1 signature: not accepted any more
    say('  host before :', await party.row());
    await mum.goto(party.path);
    await mum.getByTestId('party-food').selectOption('Pasta');
    await send(mum);
    say('  host after  :', await party.row());
  },
  async 'D. one phone, two invited children: answer for Pau, then switch the form to Jan'() {
    const party = await newParty(), aunt = await phone(), mum = await phone();
    await open(aunt, party, 'Jan');
    await aunt.locator('input[name="status"][value="yes"]').check();
    await aunt.getByTestId('party-food').selectOption('Pasta');
    await aunt.locator('input[name="adults"]').fill('1');
    await send(aunt);
    say('  Jan before  :', await party.row('Jan'));
    await mumAnswers(mum, party);
    await mum.getByTestId('party-child').selectOption({ label: 'Jan' });
    await send(mum);
    say('  Jan after   :', await party.row('Jan'));
  },
};
for (const [name, run] of Object.entries(probes)) { say(name); try { await run(); } catch (e) { say('  PROBE ERROR', String(e).split('\n')[0]); } }
await browser.close();
