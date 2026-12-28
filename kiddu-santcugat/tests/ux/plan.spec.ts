import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Independent review round 7, M7 and M8: friends must not be sent on the wrong day, or to something that was taken off. */
const at = (page: Page, now: string, baseURL: string) => page.context().addCookies([{ name: 'kiddu_now', value: now, url: baseURL }]);
const WED = '2026-11-11T10:00';

test('a plan for an event starts from its own day and time', async ({ page, baseURL }) => {
  await at(page, WED, baseURL!);
  await page.goto('/en/plan/new?item=e-concert-sat');
  await expect(page.locator('#day')).toHaveValue('2026-11-14');
  await expect(page.locator('#day option'), 'only the days it takes place').toHaveCount(1);
  await expect(page.locator('#time')).toHaveValue('11:00');
  // Six weeks ahead: the day list used to stop after two.
  await at(page, '2026-10-01T10:00', baseURL!);
  await page.goto('/en/plan/new?item=e-concert-sat');
  await expect(page.locator('#day')).toHaveValue('2026-11-14');
  await page.locator('#name').fill('Ana');
  await page.getByRole('button', { name: 'Create plan' }).click();
  await expect(page.getByTestId('plan-day')).toHaveAttribute('data-day', '2026-11-14');
  await expect(page.getByTestId('plan-event')).toContainText('11:00');
});

test('an event chosen from the list keeps its own day, whatever the day field says', async ({ page, baseURL }) => {
  await at(page, WED, baseURL!);
  const r = await page.request.post('/api/plans', { form: { lang: 'en', item: 'e-concert-sat', date: '2026-11-11', time: '10:00', name: 'Ana' } });
  expect(await r.text()).toContain('data-day="2026-11-14"');
});

test('friends are told when the event was taken off, and its link explains', async ({ page, baseURL }) => {
  await at(page, WED, baseURL!);
  const r = await page.request.post('/api/plans', { maxRedirects: 0, form: { lang: 'en', item: 'e-concert-sat', date: '2026-11-14', time: '11:00', name: 'Ana' } });
  const id = /\/p\/([\w-]+)/.exec(r.headers()['location'])![1];
  await page.goto(`/en/p/${id}`);
  await expect(page.getByTestId('plan-item-gone')).toHaveCount(0);
  const file = readdirSync('.test-store').find((f) => f.includes(id) && readFileSync(`.test-store/${f}`, 'utf8').includes('"itemId":"e-concert-sat"'))!;
  writeFileSync(`.test-store/${file}`, readFileSync(`.test-store/${file}`, 'utf8').replace('"itemId":"e-concert-sat"', '"itemId":"s-0000000000000000"'));
  await page.goto(`/en/p/${id}`);
  await expect(page.getByTestId('plan-item-gone')).toContainText('check before you go');
  const gone = await page.goto('/en/item/s-0000000000000000');
  expect(gone!.status()).toBe(404);
  await expect(page.getByTestId('item-gone')).toContainText('no longer');
});

test('a pin with a number is big enough for a thumb (round 8, m4)', async ({ page }) => {
  await page.goto('/en'); await page.locator('.leaflet-container').waitFor();
  const size = await page.evaluate(() => { // the class the map uses, whether or not the examples share a point
    const e = document.createElement('div'); e.className = 'pin-tap'; e.innerHTML = '<div class="pin many">3</div>'; document.body.append(e);
    const r = e.getBoundingClientRect(); return [r.width, r.height];
  });
  expect(size).toEqual([44, 44]);
});
