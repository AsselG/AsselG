import { expect, type Browser, type Page } from '@playwright/test';
import type { World } from './fixtures';
import { newVisitor } from './social-helpers';

/** Feature 19: a parent creates an event without an account. `page` is the host's phone. */
export interface EventWorld { eventUrl?: string; hostPath?: string; hostLink?: string; guest?: Page; status?: number; imageUrl?: string }
export const ew = (w: World) => w as unknown as World & EventWorld;
export const path = (url: string) => url.replace(/^https?:\/\/[^/]+/, '');

export async function openBuilder(page: Page) {
  await page.goto('/en/create/birthday');
  await expect(page.getByRole('heading', { name: 'Birthday party' })).toBeVisible();
}

export async function fillBirthday(page: Page, o: { name: string; age: number; date?: string; time: string; venue: string }) {
  await page.getByLabel("Child's first name").fill(o.name);
  await page.getByLabel('Turning').fill(String(o.age));
  if (o.date) await page.getByLabel('Date', { exact: true }).fill(o.date);
  await page.getByLabel('Starts').fill(o.time);
  await page.getByLabel('Place', { exact: true }).fill(o.venue);
}

export async function fillLists(page: Page, menu: string[], guests: string[]) {
  await page.getByLabel('Food choices').fill(menu.join('\n'));
  await page.getByLabel('Guests (one per line)').fill(guests.join('\n'));
}

export async function submit(page: Page) {
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.waitForLoadState('load');
}

/** Reads the two links from the "event ready" host page into the world. */
export async function readLinks(page: Page, world: World) {
  ew(world).eventUrl = path(await page.getByTestId('party-link').inputValue()).replace(/^\/(ca|es)\//, '/en/');
  ew(world).hostLink = path(await page.getByTestId('host-link').inputValue());
  ew(world).hostPath = new URL(page.url()).pathname;
}

export async function createDefault(page: Page, world: World) {
  await openBuilder(page);
  await fillBirthday(page, { name: 'Laia', age: 7, date: '2027-01-15', time: '17:30', venue: 'Salting Rubí' });
  await fillLists(page, ['Pizza', 'Hot dog', 'Sandwich'], ['Pau', 'Martina', 'Leo']);
  await submit(page);
  await expect(page.getByTestId('party-host')).toBeVisible();
  await readLinks(page, world);
}

export async function guestPage(browser: Browser, world: World): Promise<Page> {
  const g = await newVisitor(browser, world.now);
  await g.goto(ew(world).eventUrl!);
  return g;
}

export async function hostPage(page: Page, world: World) {
  await page.goto(ew(world).hostPath!);
  await expect(page.getByTestId('party-host')).toBeVisible();
}

