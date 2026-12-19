import { expect, type Browser, type Page } from '@playwright/test';
import { Given, When, Then, type World } from './fixtures';
import { newVisitor } from './social-helpers';

/** Feature 19: a parent creates an event without an account. `page` is the host's phone. */
interface EventWorld { eventUrl?: string; hostPath?: string; hostLink?: string; guest?: Page; status?: number }
const ew = (w: World) => w as unknown as World & EventWorld;
const path = (url: string) => url.replace(/^https?:\/\/[^/]+/, '');

async function openBuilder(page: Page) {
  await page.goto('/en/create/birthday');
  await expect(page.getByRole('heading', { name: 'Birthday party' })).toBeVisible();
}

async function fillBirthday(page: Page, o: { name: string; age: number; date?: string; time: string; venue: string }) {
  await page.getByLabel("Child's first name").fill(o.name);
  await page.getByLabel('Turning').fill(String(o.age));
  if (o.date) await page.getByLabel('Date', { exact: true }).fill(o.date);
  await page.getByLabel('Starts').fill(o.time);
  await page.getByLabel('Place', { exact: true }).fill(o.venue);
}

async function fillLists(page: Page, menu: string[], guests: string[]) {
  await page.getByLabel('Food choices').fill(menu.join('\n'));
  await page.getByLabel('Guests (one per line)').fill(guests.join('\n'));
}

async function submit(page: Page) {
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.waitForLoadState('load');
}

/** Reads the two links from the "event ready" host page into the world. */
async function readLinks(page: Page, world: World) {
  ew(world).eventUrl = path(await page.getByTestId('party-link').inputValue()).replace(/^\/(ca|es)\//, '/en/');
  ew(world).hostLink = path(await page.getByTestId('host-link').inputValue());
  ew(world).hostPath = new URL(page.url()).pathname;
}

async function createDefault(page: Page, world: World) {
  await openBuilder(page);
  await fillBirthday(page, { name: 'Laia', age: 7, date: '2027-01-15', time: '17:30', venue: 'Salting Rubí' });
  await fillLists(page, ['Pizza', 'Hot dog', 'Sandwich'], ['Pau', 'Martina', 'Leo']);
  await submit(page);
  await expect(page.getByTestId('party-host')).toBeVisible();
  await readLinks(page, world);
}

async function guestPage(browser: Browser, world: World): Promise<Page> {
  const g = await newVisitor(browser, world.now);
  await g.goto(ew(world).eventUrl!);
  return g;
}

async function hostPage(page: Page, world: World) {
  await page.goto(ew(world).hostPath!);
  await expect(page.getByTestId('party-host')).toBeVisible();
}

// ---------- Entry ----------
Given('a parent is on the home page', async ({ page }) => {
  await page.goto('/en');
});
When('they tap {string}', async ({ page }, name: string) => {
  await page.getByRole('link', { name }).first().click();
  await page.waitForLoadState('load');
});
Then('they can choose {string}', async ({ page }, name: string) => {
  await page.getByTestId('template-birthday').filter({ hasText: name }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
});
Then('events for businesses are shown as coming soon', async ({ page }) => {
  await page.goBack();
  const biz = page.getByTestId('template-business');
  await expect(biz).toContainText('Coming soon');
  await expect(biz.locator('a')).toHaveCount(0);
});

// ---------- Builder ----------
Given('a parent is creating a birthday party', async ({ page }) => {
  await openBuilder(page);
});
When('they fill in {word} turning {int} on {word} at {word} at {string}', async ({ page }, name: string, age: number, date: string, time: string, venue: string) => {
  await fillBirthday(page, { name, age, date, time, venue });
});
When('they add the food choices {string} and {string} and the guests {string} and {string}', async ({ page }, f1: string, f2: string, g1: string, g2: string) => {
  await fillLists(page, [f1, f2], [g1, g2]);
});
When('they create the event', async ({ page, world }) => {
  await submit(page);
  if (await page.getByTestId('party-host').count()) await readLinks(page, world);
});
When('they create the event without a date', async ({ page }) => {
  await fillBirthday(page, { name: 'Laia', age: 7, time: '17:30', venue: 'Salting Rubí' });
  await fillLists(page, ['Pizza'], ['Pau']);
  await submit(page);
});
Then('they get an invitation link to share and a private host link', async ({ page, world }) => {
  await expect(page.getByTestId('party-link')).toHaveValue(/\/party\/[\w-]{8,}$/);
  await expect(page.getByTestId('host-link')).toHaveValue(/\/party\/[\w-]{8,}\/k\/[\w-]{16,}$/);
  expect(ew(world).hostLink).not.toEqual(ew(world).eventUrl);
});
Then('the invitation shows {string} with {string} and {string}', async ({ browser, world }, title: string, a: string, b: string) => {
  const g = await guestPage(browser, world);
  await expect(g.getByTestId('party-title')).toHaveText(title);
  for (const c of [a, b]) await expect(g.locator(`[data-testid="party-guest"][data-child="${c}"]`)).toBeVisible();
});
Then('they are told the date is missing', async ({ page }) => {
  await expect(page.getByTestId('create-error')).toContainText('Date');
  await expect(page.getByLabel('Date', { exact: true })).toHaveAttribute('aria-invalid', 'true');
});
Then('what they typed is still there', async ({ page }) => {
  await expect(page.getByLabel("Child's first name")).toHaveValue('Laia');
  await expect(page.getByLabel('Place', { exact: true })).toHaveValue('Salting Rubí');
  await expect(page.getByLabel('Guests (one per line)')).toHaveValue('Pau');
});

// ---------- Host access ----------
Given('a parent has created a birthday party', async ({ page, world }) => {
  await createDefault(page, world);
});
When('they open the invitation', async ({ page, world }) => {
  await page.goto(ew(world).eventUrl!);
});
Then('they see a button to manage the event', async ({ page, world }) => {
  await page.getByTestId('party-manage').click();
  await expect(page.getByTestId('party-host')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(ew(world).hostPath);
});
When('they open the private host link on another phone', async ({ browser, world }) => {
  const other = await newVisitor(browser, world.now);
  world.extra.otherPhone = other;
  await other.goto(ew(world).hostLink!);
});
Then('they can manage the event there', async ({ world }) => {
  const other = world.extra.otherPhone;
  await expect(other.getByTestId('party-host')).toBeVisible();
  await other.goto(ew(world).eventUrl!); // and the invitation now offers "manage" on that phone too
  await expect(other.getByTestId('party-manage')).toBeVisible();
});
When('a guest opens the invitation', async ({ browser, world }) => {
  ew(world).guest = await guestPage(browser, world);
});
Then('they see no button to manage the event', async ({ world }) => {
  const g = ew(world).guest!;
  await expect(g.getByTestId('party-title')).toBeVisible();
  await expect(g.getByTestId('party-manage')).toHaveCount(0);
});
Then('the host page without the host link shows {string}', async ({ world }, text: string) => {
  const g = ew(world).guest!;
  const res = await g.goto(ew(world).hostPath!);
  expect(res?.status()).toBe(404);
  await expect(g.getByText(text, { exact: true })).toBeVisible();
});

// ---------- Updates and questions ----------
When('the host posts the update {string}', async ({ page, world }, text: string) => {
  await hostPage(page, world);
  await page.getByLabel('Post an update').fill(text);
  await page.getByRole('button', { name: 'Post update' }).click();
  await page.waitForLoadState('load');
});
Then('guests see {string} in the updates on the invitation', async ({ browser, world }, text: string) => {
  const g = await guestPage(browser, world);
  await expect(g.getByTestId('party-updates').getByTestId('party-update').filter({ hasText: text })).toHaveCount(1);
});
When('a guest asks {string}', async ({ browser, world }, q: string) => {
  const g = await guestPage(browser, world);
  ew(world).guest = g;
  await g.getByLabel('Ask the host a question').fill(q);
  await g.getByRole('button', { name: 'Ask' }).click();
  await g.waitForLoadState('load');
  await expect(g.getByTestId('party-asked')).toBeVisible();
});
Then('other guests do not see {string}', async ({ browser, world }, q: string) => {
  const other = await guestPage(browser, world);
  await expect(other.getByTestId('party-title')).toBeVisible();
  expect(await other.content()).not.toContain(q);
});
Then('the host sees the question {string}', async ({ page, world }, q: string) => {
  await hostPage(page, world);
  await expect(page.getByTestId('host-question').filter({ hasText: q })).toHaveCount(1);
});
When('the host answers {string}', async ({ page }, a: string) => {
  const item = page.getByTestId('host-question').first();
  await item.getByRole('textbox').fill(a);
  await item.getByRole('button', { name: 'Publish answer' }).click();
  await page.waitForLoadState('load');
});
Then('guests see {string} answered with {string}', async ({ browser, world }, q: string, a: string) => {
  const g = await guestPage(browser, world);
  const item = g.getByTestId('party-qa-item').filter({ hasText: q });
  await expect(item).toHaveCount(1);
  await expect(item.getByTestId('qa-answer')).toHaveText(a);
});

// ---------- Changes ----------
Given('a guest answered for {string}: coming, food {string}', async ({ browser, world }, child: string, food: string) => {
  const g = await guestPage(browser, world);
  ew(world).guest = g;
  await g.getByTestId('party-child').selectOption({ label: child });
  await g.getByRole('radio', { name: "Yes, we'll be there" }).check();
  await g.getByTestId('party-food').selectOption(food);
  await g.getByTestId('party-send').click();
  await g.waitForLoadState('load');
  await expect(g.getByTestId('party-thanks')).toBeVisible();
});
When('the host changes the start time to {word}', async ({ page, world }, time: string) => {
  await hostPage(page, world);
  await page.getByLabel('Starts').fill(time);
  await page.getByRole('button', { name: 'Save details' }).click();
  await page.waitForLoadState('load');
});
Then('that guest sees that the time changed to {string}', async ({ world }, time: string) => {
  const g = ew(world).guest!;
  await g.goto(ew(world).eventUrl!);
  await expect(g.getByTestId('party-changed')).toContainText(time);
  await expect(g.getByTestId('party-time')).toHaveText(new RegExp(`^${time}`));
});
Then('the calendar subscription on the invitation starts at {word}', async ({ browser, world }, time: string) => {
  const g = await guestPage(browser, world);
  const href = await g.getByTestId('party-subscribe').getAttribute('href');
  expect(href).toMatch(/^webcal:\/\//);
  const res = await g.request.get(href!.replace(/^webcal:\/\/[^/]+/, ''));
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain(`DTSTART;TZID=Europe/Madrid:20270115T${time.replace(':', '')}00`);
});

// ---------- Your events ----------
When('the host opens the home page', async ({ page }) => {
  await page.goto('/en');
});
Then('they see the event under {string} as the host', async ({ page }, heading: string) => {
  const sec = page.getByTestId('my-events');
  await expect(sec.getByRole('heading', { name: heading })).toBeVisible();
  await expect(sec.locator('[data-testid="my-event"][data-role="host"]')).toContainText('Laia is turning 7!');
});
Then('the guest sees the event under {string} as invited', async ({ world }, heading: string) => {
  const g = ew(world).guest!;
  await g.goto('/en');
  const sec = g.getByTestId('my-events');
  await expect(sec.getByRole('heading', { name: heading })).toBeVisible();
  await expect(sec.locator('[data-testid="my-event"][data-role="guest"]')).toContainText('Laia is turning 7!');
});
