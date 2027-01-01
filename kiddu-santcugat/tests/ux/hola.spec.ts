import { expect, test } from '@playwright/test';
import { ADVERT } from '../../lib/advert-text';

/** The page parents send to other parents (proposed as features/23, see docs/proposals). */
test.beforeEach(async ({ context, baseURL }) => context.addCookies([{ name: 'kiddu_now', value: '2026-11-11T10:00', url: baseURL! }]));

test('a parent sees what is really on and opens the map at this weekend', async ({ page }) => {
  await page.goto('/en?when=weekend');
  const onTheMap = Number(/\d+/.exec(await page.locator('.live').first().innerText())![0]);
  await page.goto('/en/hola');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What are wedoing today?'); // two lines
  await expect(page.getByTestId('hola-count')).toHaveText(`${onTheMap} things to do this weekend`);
  expect(await page.getByTestId('hola-event').count()).toBeGreaterThan(0);
  await expect(page.locator('.mainnav'), 'one thing to do here: open the map').toBeHidden();
  const open = page.getByTestId('hola-open'), box = (await open.boundingBox())!;
  expect(box.y + box.height, 'the button is on the first screen').toBeLessThan(page.viewportSize()!.height);
  await open.click();
  await expect(page).toHaveURL(/\/en\?when=weekend$/);
  await expect(page.getByTestId('area-name')).toBeVisible();
});

test('the film starts on screen, and stays stopped when a parent stops it', async ({ page }) => {
  await page.goto('/ca/hola');
  const film = page.getByTestId('film'), button = page.getByTestId('film-button');
  await film.scrollIntoViewIfNeeded();
  await expect(film).toHaveAttribute('data-on', 'true');
  await expect(button).toHaveAccessibleName(ADVERT.ca.pause);
  await button.click();
  await expect(film).toHaveAttribute('data-on', 'false');
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300); await film.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await expect(film).toHaveAttribute('data-on', 'false');
});

test('with less motion asked for, the film waits for a tap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/hola');
  await page.getByTestId('film').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await expect(page.getByTestId('film')).toHaveAttribute('data-on', 'false');
  await page.getByRole('button', { name: ADVERT.es.play }).click();
  await expect(page.getByTestId('film')).toHaveAttribute('data-on', 'true');
});

test('the WhatsApp message carries the page, with a picture, in every language, and nothing is remembered', async ({ page, context }) => {
  for (const lang of ['en', 'ca', 'es'] as const) {
    await page.goto(`/${lang}/hola`);
    const text = new URL((await page.getByTestId('hola-share').getAttribute('href'))!).searchParams.get('text')!;
    expect(text).toContain(ADVERT[lang].message);
    expect(text).toMatch(new RegExp(`https?://[^ ]+/${lang}/hola$`));
    const picture = (await page.locator('meta[property="og:image"]').getAttribute('content'))!;
    expect(picture).toMatch(new RegExp(`/hola/share-${lang}\\.png$`));
    for (const file of [picture, `/hola/kiddu-${lang}.mp4`, `/hola/poster-${lang}.webp`, `/hola/plan-${lang}.webp`, `/hola/party-${lang}.webp`]) expect((await page.request.head(new URL(file, page.url()).pathname)).status(), file).toBe(200);
  }
  expect((await context.cookies()).map((c) => c.name)).toEqual(['kiddu_now']);
});
