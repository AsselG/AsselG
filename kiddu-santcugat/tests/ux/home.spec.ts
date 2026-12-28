import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { INTRO } from '../../lib/intro-text';

/** The introduction for new visitors and the privacy notes (proposed as features/21, see docs/proposals). */
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
type Axe = { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> };

test('a new visitor sees the introduction, tidies the chat and can start an invitation', async ({ page, context }) => {
  await page.goto('/en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('It takes a village. Not 47 messages.');
  await expect(page.getByTestId('intro-card')).toHaveCount(0);
  const button = (await page.getByTestId('intro-tidy').boundingBox())!, bar = (await page.locator('.mainnav').boundingBox())!;
  expect(button.y + button.height, 'the button is on the first screen').toBeLessThan(bar.y);
  await page.getByTestId('intro-tidy').click();
  await expect(page.getByTestId('intro-card')).toContainText('12 children coming');
  await page.getByTestId('intro-tidy').click();
  await expect(page.getByTestId('intro-card')).toHaveCount(0);
  expect(await context.cookies(), 'the introduction remembers nothing').toEqual([]);
  await page.getByTestId('intro-create').click();
  await expect(page).toHaveURL(/\/en\/create\/birthday$/);
});

test('the chat tidies itself for visitors who only watch', async ({ page }) => {
  await page.goto('/en');
  await expect(page.getByTestId('intro-card')).toBeVisible({ timeout: 12_000 });
});

test('the map is one tap away, and filtering goes back to the map, not the introduction', async ({ page }) => {
  await page.goto('/en');
  await page.getByTestId('intro-explore').click();
  await expect(page.getByTestId('area-name')).toBeInViewport();
  await page.locator('[data-when="weekend"]').click();
  await expect(page).toHaveURL(/when=weekend/);
  await expect(page.getByTestId('intro')).toHaveCount(0);
  await page.locator('[data-when="any"]').click();
  await expect(page).toHaveURL(/\/en#explore$/);
  await expect(page.getByTestId('area-name')).toBeInViewport();
});

test('a family Kiddu knows on this phone goes straight to its map', async ({ page }) => {
  await page.request.post('/api/profile', { multipart: { firstName: 'Marta', ages: '4', lang: 'en' } });
  await page.goto('/en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sant Cugat del Vallès');
  await expect(page.getByTestId('intro')).toHaveCount(0);
});

test('the privacy notes are one tap from every page and match the settings', async ({ page }) => {
  await page.goto('/en/create/birthday');
  await page.locator('footer').getByRole('link', { name: 'Privacy notes' }).click();
  await expect(page.getByTestId('privacy-party').getByTestId('privacy-deleted')).toContainText('14 days'); // config parties.delete_days_after_party
  await expect(page.getByTestId('privacy-plan').getByTestId('privacy-deleted')).toContainText('7 days');   // config plans.delete_days_after_plan
  await expect(page.getByTestId('privacy-page')).toContainText('United States');
});

test('a shared home page has a picture in every language', async ({ page }) => {
  for (const lang of ['en', 'ca', 'es'] as const) {
    await page.goto(`/${lang}`);
    const url = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(url).toMatch(new RegExp(`^https?://.*/og-${lang}\\.png$`));
    const r = await page.request.get(new URL(url!).pathname);
    expect(r.headers()['content-type']).toBe('image/png');
    expect((await r.body()).length, 'small enough for WhatsApp').toBeLessThan(300_000);
  }
});

for (const scheme of ['light', 'dark'] as const) {
  test(`introduction: fits a 320px phone, big buttons, accessible (${scheme})`, async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true, colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    for (const lang of Object.keys(INTRO)) {
      await page.goto(`/${lang}`);
      await page.addScriptTag({ content: AXE });
      for (const state of ['chat', 'card']) {
        if (state === 'card') await page.getByTestId('intro-tidy').click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${lang} ${state}`).toBeLessThanOrEqual(320);
        for (const b of await page.locator('.intro .btn, .stage-btn, .intro-in a').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const bad = await page.evaluate(async () => (await (window as unknown as { axe: Axe }).axe.run('.intro', { resultTypes: ['violations'] })).violations.filter((v) => /serious|critical/.test(v.impact)).map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join()}`));
        expect(bad, `${lang} ${state}`).toEqual([]);
      }
    }
    await ctx.close();
  });
}
