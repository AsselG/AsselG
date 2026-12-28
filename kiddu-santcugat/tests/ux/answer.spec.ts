import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';

/** Review 2026-12-28 round 4: what families go through when they come back, tap twice or use a phone without cookies. */
let host: Page, party = '', id = '', pau = '';
const newPhone = async (browser: Browser, baseURL: string) => (await browser.newContext({ baseURL, viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true })).newPage();
const hostRow = async () => { await host.goto(`${party}/host`); return host.locator('[data-testid="host-guest"][data-child="Pau"]').innerText(); };

test.beforeEach(async ({ browser, baseURL }) => {
  host = await newPhone(browser, baseURL!);
  await host.goto('/en');
  const r = await host.request.post('/api/party', { maxRedirects: 0, multipart: { lang: 'en', honoree: 'Laia', date: '2099-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nPasta', children: 'Pau\nJan' } });
  party = /(\/en\/party\/[\w-]+)\/host/.exec(r.headers()['location'])![1]; id = party.split('/').pop()!;
  await host.goto(party);
  pau = (await host.locator('select[name="guest"] option', { hasText: 'Pau' }).getAttribute('value'))!;
});

async function answerAsMum(p: Page) {
  await p.goto(party);
  await p.getByTestId('party-child').selectOption(pau);
  await p.getByRole('radio', { name: "Yes, we'll be there" }).check();
  await p.getByTestId('party-food').selectOption('Pizza');
  await p.getByText('Brothers or sisters coming too (optional)').click();
  await p.getByTestId('party-sibling-name').first().fill('Ona');
  await p.getByTestId('party-sibling-food').first().selectOption('Pasta');
  await p.locator('input[name="adults"]').fill('2');
  await p.locator('input[name="parent"]').fill('Marta');
  await p.getByTestId('party-note').fill('Nut allergy');
  await p.getByTestId('party-send').click();
  await expect(p.getByTestId('party-thanks')).toContainText('Pau is on the list');
}

/** Review round 5, M1 and M2: the number of adults is for the host only, and nobody erases it without meaning to. */
test('the number of adults is never shown to a guest, and a form left alone does not change it', async ({ browser, baseURL }) => {
  const mum = await newPhone(browser, baseURL!), dad = await newPhone(browser, baseURL!), stranger = await newPhone(browser, baseURL!);
  await answerAsMum(mum);
  const adults = (p: Page) => p.locator('input[name="adults"]');
  await expect(adults(mum), 'not even to the phone that answered').toHaveValue('');
  // A stranger opens the filled form, taps Send without typing, and looks at what comes back.
  await stranger.goto(`${party}?g=${pau}`);
  await stranger.getByTestId('party-send').click();
  await expect(stranger.getByTestId('party-thanks')).toBeVisible();
  await expect(adults(stranger)).toHaveValue('');
  // The other parent, first visit, own phone, does not touch the field.
  await dad.goto(party);
  await expect(adults(dad)).toHaveValue('');
  await expect(dad.getByTestId('party-adults-keep'), 'empty keeps the old number, so "nobody" has to be written').toHaveText('Write 0 if nobody stays. Empty keeps the number already sent.');
  await dad.getByTestId('party-child').selectOption(pau);
  await dad.getByRole('radio', { name: "Yes, we'll be there" }).check();
  await dad.getByTestId('party-food').selectOption('Pasta');
  await dad.getByTestId('party-send').click();
  await expect(dad.getByTestId('party-thanks')).toBeVisible();
  const cells = async () => { await hostRow(); return host.locator('[data-testid="host-guest"][data-child="Pau"] td').allInnerTexts(); };
  expect((await cells())[4]).toBe('2');
  await adults(dad).fill('0');
  await dad.getByTestId('party-send').click();
  await expect(dad.getByTestId('party-thanks')).toBeVisible();
  expect((await cells())[4]).toBe('0');
});

/** Review round 5, m2: one phone answering for two invited children. */
test('choosing another child empties the answers of the first one and keeps the note being written', async ({ browser, baseURL }) => {
  const aunt = await newPhone(browser, baseURL!);
  await answerAsMum(aunt);
  await aunt.getByTestId('party-note').fill('Arrives late');
  await aunt.getByTestId('party-child').selectOption({ label: 'Jan' });
  await expect(aunt.getByTestId('party-food')).toHaveValue('');
  await expect(aunt.getByTestId('party-sibling-name').first()).toHaveValue('');
  await expect(aunt.getByRole('radio', { name: "Yes, we'll be there" })).not.toBeChecked();
  await expect(aunt.getByTestId('party-note')).toHaveValue('Arrives late');
  // Back to the first child: the emptied sister must not count as taken out.
  await aunt.getByTestId('party-child').selectOption(pau);
  await aunt.getByRole('radio', { name: "Yes, we'll be there" }).check();
  await aunt.getByTestId('party-food').selectOption('Pizza');
  await aunt.getByTestId('party-send').click();
  await expect(aunt.getByTestId('party-thanks')).toBeVisible();
  expect(await hostRow()).toContain('Ona (Pasta)');
});

test('a phone with a cookie from the earlier version changes the food: only the name has to be written again, and the form says so', async ({ browser, baseURL }) => {
  const mum = await newPhone(browser, baseURL!);
  await answerAsMum(mum);
  // The deployed version's cookie: the child's id with a signature this version does not accept.
  await mum.context().addCookies([{ name: `kiddu_party_${id}`, value: `${pau}.${'A'.repeat(43)}`, url: baseURL! }]);
  await mum.goto(party);
  await expect(mum.getByTestId('party-sibling-name').first()).toHaveValue('Ona');
  await expect(mum.locator('input[name="adults"]')).toHaveValue('');
  await expect(mum.getByTestId('party-adults-keep')).toBeVisible();
  await expect(mum.getByTestId('party-name-help')).toBeVisible();
  await expect(mum.getByTestId('party-note-clear')).toHaveCount(0);
  expect(await mum.content()).not.toContain('Nut allergy');
  await mum.getByTestId('party-food').selectOption('Pasta');
  await mum.getByTestId('party-send').click();
  await expect(mum.getByTestId('party-thanks')).toBeVisible();
  const row = await hostRow();
  for (const x of ['Pasta', 'Ona (Pasta)', 'Nut allergy', '2']) expect(row).toContain(x);
  expect(row, 'the name was left empty').not.toContain('Marta');
  // The family can still take the sister out, because the form shows her.
  await mum.getByTestId('party-sibling-name').first().fill('');
  await mum.getByTestId('party-sibling-food').first().selectOption('');
  await mum.getByTestId('party-send').click();
  await expect(mum.getByTestId('party-siblings')).toHaveCount(0);
});

test('a double tap on Send sends once', async ({ browser, baseURL }) => {
  const mum = await newPhone(browser, baseURL!);
  await answerAsMum(mum);
  let posts = 0;
  mum.on('request', (r) => { if (r.method() === 'POST') posts++; });
  await mum.route('**/answer', async (r) => { await new Promise((x) => setTimeout(x, 1200)); await r.continue().catch(() => {}); }); // a slow connection
  await mum.getByTestId('party-food').selectOption('Pasta');
  await mum.evaluate(() => {
    const b = document.querySelector<HTMLButtonElement>('[data-testid="party-send"]')!;
    b.click(); setTimeout(() => b.click(), 300);
  });
  await mum.waitForTimeout(3000);
  await expect(mum.getByTestId('party-thanks')).toBeVisible();
  await expect(mum.locator('[data-testid="party-guest"][data-child="Pau"]')).toHaveAttribute('data-food', 'Pasta');
  expect(posts).toBe(1);
  expect(await hostRow()).toContain('Marta');
});

test('a phone that refuses cookies still gets a thank-you; the same address opened later does not say so', async ({ page, request, baseURL }) => {
  const r = await request.post(`/api/party/${id}/answer`, { maxRedirects: 0, multipart: { lang: 'en', guest: pau, status: 'yes', food: 'Pizza' } });
  const to = new URL(r.headers()['location'], baseURL);
  await page.goto(to.pathname + to.search);
  await expect(page.getByTestId('party-thanks')).toHaveText('Thank you, your answer was sent. You can see it in the list below.');
  to.searchParams.set('t', String(Date.now() - 10 * 60_000));
  await page.goto(to.pathname + to.search);
  await expect(page.getByTestId('party-thanks')).toHaveCount(0);
});

test('a name with a dot is explained and the note stays in the form', async ({ page }) => {
  await page.goto(party);
  await page.getByTestId('party-child').selectOption('new');
  await page.getByTestId('party-new-child').fill('Biel P.');
  await page.getByRole('radio', { name: "Yes, we'll be there" }).check();
  await page.getByTestId('party-food').selectOption('Pizza');
  await page.getByTestId('party-note').fill('Nut allergy');
  await page.getByTestId('party-send').click();
  await expect(page.getByTestId('party-error')).toHaveText('Names can only have letters, spaces, hyphens and apostrophes.');
  await expect(page.getByTestId('party-note')).toHaveValue('Nut allergy');
  await page.getByTestId('party-new-child').fill('Biel P');
  await page.getByTestId('party-send').click();
  await expect(page.getByTestId('party-thanks')).toContainText('Biel P is on the list');
});

test('a small sideways photo is turned upright on the phone before it is sent', async ({ page }) => {
  const file = 'tests/fixtures/images/sideways-restarts.jpg';
  expect(readFileSync(file).length, 'a small file').toBeLessThan(1_000_000);
  await page.goto('/en/create/birthday');
  await page.getByLabel('Invitation image (optional)').setInputFiles(file);
  await expect(page.locator('.image-preview img')).toBeVisible();
  const sent = await page.locator('input[name="image"]').evaluate(async (el: HTMLInputElement) => {
    const f = el.files![0], bytes = new Uint8Array(await f.arrayBuffer()), bmp = await createImageBitmap(f);
    return { width: bmp.width, height: bmp.height, exif: new TextDecoder('latin1').decode(bytes).includes('Exif') };
  });
  expect(sent).toEqual({ width: 48, height: 64, exif: false }); // stored 64×48 with a "turn me" note
});
