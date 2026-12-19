import { expect, type Page } from '@playwright/test';
import { Given, When, Then } from './fixtures';
import { ew, guestPage, hostPage, path } from './event-helpers';

/** Feature 20: invitation image. */
const fixture = (name: string) => `tests/fixtures/images/${name}`;

async function shownImage(g: Page) {
  const img = g.getByTestId('party-image');
  await expect(img).toBeVisible();
  expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), 'the picture loads').toBe(true);
  return path((await img.getAttribute('src'))!);
}

When('they add the invitation image {string}', async ({ page }, name: string) => {
  await page.getByLabel('Invitation image (optional)').setInputFiles(fixture(name));
});

Then('the invitation shows the image', async ({ browser, world }) => {
  const g = await guestPage(browser, world);
  ew(world).imageUrl = await shownImage(g);
});

Then('the link preview of the invitation uses the image', async ({ browser, world }) => {
  const g = await guestPage(browser, world);
  const og = await g.locator('meta[property="og:image"]').getAttribute('content');
  expect(og, 'og:image is an absolute address').toMatch(/^https?:\/\/[^/]+\/api\/party\/[\w-]+\/image\/[\w-]+$/);
  const res = await g.request.get(path(og!));
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/^image\/(png|jpeg|webp)$/);
});

Then('they are told only pictures can be added', async ({ page }) => {
  await expect(page.getByTestId('image-error')).toHaveText(/Only pictures/);
  expect(await page.getByLabel('Invitation image (optional)').evaluate((el: HTMLInputElement) => el.files?.length ?? 0)).toBe(0);
});

Then('the name and place they typed are still there', async ({ page }) => {
  await expect(page.getByLabel("Child's first name")).toHaveValue('Laia');
  await expect(page.getByLabel('Place', { exact: true })).toHaveValue('Salting Rubí');
});

Then('the image guests can open has no location or camera data', async ({ browser, world }) => {
  const g = await guestPage(browser, world);
  const src = await shownImage(g);
  const bytes = Buffer.from(await (await g.request.get(src)).body());
  expect(bytes.subarray(0, 2).toString('hex'), 'still a JPEG').toBe('ffd8');
  expect(bytes.includes(Buffer.from('Exif')), 'no EXIF block').toBe(false);
  expect(bytes.includes(Buffer.from('TestCam')), 'no camera name').toBe(false);
});

async function setImage(page: Page, name: string) {
  const form = page.getByTestId('host-image');
  await form.getByLabel('Invitation image (optional)').setInputFiles(fixture(name));
  await form.getByRole('button', { name: 'Save image' }).click();
  await page.waitForLoadState('load');
}

Given('the host sets the invitation image {string}', async ({ page, world }, name: string) => {
  await hostPage(page, world);
  await setImage(page, name);
  await expect(page.getByTestId('host-image').locator('img')).toBeVisible();
  ew(world).imageUrl = path((await page.getByTestId('host-image').locator('img').getAttribute('src'))!);
});

When('the host removes the invitation image', async ({ page, world }) => {
  await hostPage(page, world);
  await page.getByTestId('host-image').getByRole('button', { name: 'Remove image' }).click();
  await page.waitForLoadState('load');
});

Then('the invitation shows no image', async ({ browser, world }) => {
  const g = await guestPage(browser, world);
  await expect(g.getByTestId('party-title')).toBeVisible();
  await expect(g.getByTestId('party-image')).toHaveCount(0);
  expect((await g.request.get(ew(world).imageUrl!)).status(), 'the removed picture is gone').toBe(404);
});

When('the host deletes the event', async ({ page, world }) => {
  await hostPage(page, world);
  await page.getByText('Delete event and answers').first().click(); // opens the confirm step
  await page.getByRole('button', { name: 'Delete event and answers' }).click();
  await page.waitForLoadState('load');
});

Then('the image can no longer be opened', async ({ page, world }) => {
  expect((await page.request.get(ew(world).imageUrl!)).status()).toBe(404);
});

Then('no field overlaps another', async ({ page }) => {
  const boxes = await page.getByTestId('birthday-builder').locator('input:not([type=hidden]), select, textarea').evaluateAll((els) =>
    els.map((e) => { const r = e.getBoundingClientRect(); return { id: e.id, x: r.x, y: r.y, r: r.right, b: r.bottom }; }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    const overlap = a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1;
    expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false);
  }
  const width = page.viewportSize()!.width;
  for (const b of boxes) expect(b.r, `${b.id} fits the screen`).toBeLessThanOrEqual(width);
});
