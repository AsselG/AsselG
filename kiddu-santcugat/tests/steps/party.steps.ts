import { expect, type Page } from '@playwright/test';
import { Given, When, Then, site, type World } from './fixtures';
import { adminLogin } from './pipeline-helpers';
import { newVisitor } from './social-helpers';

/** Party set up by the Background, created through the host screens on first use. */
interface PartyWorld {
  party?: { honoree: string; age: number; date: string; time: string; venue: string; menu: string[]; children: string[] };
  partyUrl?: string;
  hostUrl?: string;
  status?: number;
}
const pw = (w: World) => w as unknown as World & PartyWorld;

async function createViaHost(page: Page, p: NonNullable<PartyWorld['party']>, login = true) {
  if (login) await adminLogin(page);
  await page.goto('/en/admin/parties');
  await page.getByLabel("Birthday child's first name").fill(p.honoree);
  await page.getByLabel('Turning (age, optional)').fill(String(p.age));
  await page.getByLabel('Date', { exact: true }).fill(p.date);
  await page.getByLabel('Starts').fill(p.time);
  await page.getByLabel('Place').fill(p.venue);
  await page.getByLabel('Food choices').fill(p.menu.join('\n'));
  if (p.children.length) await page.getByLabel('Invited children (optional now, one per line)').fill(p.children.join('\n'));
  await page.getByRole('button', { name: 'Create party' }).click();
  await expect(page.getByTestId('party-host')).toBeVisible();
  await fitsPhone(page);
}

/** Phone layout guard: nothing may widen the page past the screen (a wide admin tab row once did). */
async function fitsPhone(page: Page) {
  // Compare with the device width: on a phone, innerWidth grows with an overflowing page, so it cannot be the yardstick.
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll, 'page is wider than the phone screen').toBeLessThanOrEqual(page.viewportSize()!.width);
}

const shareLink = async (host: Page) => (await host.getByTestId('party-link').inputValue()).replace(/^https?:\/\/[^/]+/, '').replace(/^\/ca\//, '/en/');

/** Creates the Background party once, in a separate host browser, so the parent's browser has no admin cookie. */
async function ensureParty(browser: import('@playwright/test').Browser, world: World) {
  const w = pw(world);
  if (w.partyUrl) return;
  const host = await newVisitor(browser, world.now);
  world.extra.host = host;
  await createViaHost(host, w.party!);
  w.hostUrl = new URL(host.url()).pathname;
  w.partyUrl = await shareLink(host);
}

const guest = (page: Page, child: string) => page.locator(`[data-testid="party-guest"][data-child="${child}"]`);

async function answer(page: Page, child: string, o: { coming: boolean; food?: string; sibling?: [string, string]; note?: string; notListed?: boolean }) {
  if (o.notListed) {
    await page.getByTestId('party-child').selectOption('new');
    await page.getByTestId('party-new-child').fill(child);
  } else {
    await page.getByTestId('party-child').selectOption({ label: child });
  }
  await page.getByRole('radio', { name: o.coming ? "Yes, we'll be there" : "Sorry, we can't come" }).check();
  if (o.food) await page.getByTestId('party-food').selectOption(o.food);
  if (o.sibling) {
    await page.getByText('Brothers or sisters coming too (optional)').click();
    await page.getByTestId('party-sibling-name').first().fill(o.sibling[0]);
    await page.getByTestId('party-sibling-food').first().selectOption(o.sibling[1]);
  }
  if (o.note) await page.getByTestId('party-note').fill(o.note);
  await page.getByTestId('party-send').click();
  await page.waitForLoadState('load');
}

// ---------- Background ----------
Given('the host has created the party {string} for {word} turning {int}', async ({ world }, _title: string, honoree: string, age: number) => {
  pw(world).party = { honoree, age, date: '', time: '', venue: '', menu: [], children: [] };
});
Given('the party is on {word} at {word} at {string}', async ({ world }, date: string, time: string, venue: string) => {
  Object.assign(pw(world).party!, { date, time, venue });
});
Given('the food choices are {string}, {string} and {string}', async ({ world }, a: string, b: string, c: string) => {
  pw(world).party!.menu = [a, b, c];
});
Given('the invited children are {string}, {string} and {string}', async ({ world }, a: string, b: string, c: string) => {
  pw(world).party!.children = [a, b, c];
});

// ---------- Parent ----------
When('a parent opens the party link', async ({ page, browser, world }) => {
  await ensureParty(browser, world);
  const res = await page.goto(pw(world).partyUrl!);
  pw(world).status = res?.status();
  if (res?.ok()) await fitsPhone(page);
});

Given('{string} has answered coming with food {string}', async ({ browser, world }, child: string, food: string) => {
  await ensureParty(browser, world);
  const other = await newVisitor(browser, world.now);
  await other.goto(pw(world).partyUrl!);
  await answer(other, child, { coming: true, food });
  await expect(guest(other, child)).toHaveAttribute('data-status', 'yes');
});

When('they answer for {string}: coming, food {string}', async ({ page }, child: string, food: string) => {
  await answer(page, child, { coming: true, food });
});
When('they answer for {string}: coming, food {string}, with sister {string} eating {string}', async ({ page }, child: string, food: string, sis: string, sisFood: string) => {
  await answer(page, child, { coming: true, food, sibling: [sis, sisFood] });
});
When('they answer for {string}: not coming', async ({ page }, child: string) => {
  await answer(page, child, { coming: false });
});
When('they answer for a child not on the list called {string}: coming, food {string}', async ({ page }, child: string, food: string) => {
  await answer(page, child, { coming: true, food, notListed: true });
});
When('they answer for {string}: coming, without choosing food', async ({ page }, child: string) => {
  await answer(page, child, { coming: true });
});
When('they answer for {string}: coming, food {string}, note {string}', async ({ page }, child: string, food: string, note: string) => {
  await answer(page, child, { coming: true, food, note });
});

Then('they see {string}', async ({ page, world }, text: string) => {
  if (text === 'Page not found') expect(pw(world).status).toBe(404);
  await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
});
Then('they see the date {string} and the time {string}', async ({ page }, date: string, time: string) => {
  await expect(page.getByTestId('party-date')).toHaveText(new RegExp(date));
  await expect(page.getByTestId('party-time')).toHaveText(new RegExp(`^${time}`));
});
Then('they see the place {string} with a link to a map', async ({ page }, venue: string) => {
  await expect(page.getByTestId('party-venue')).toHaveText(venue);
  const href = await page.getByTestId('party-map').getAttribute('href');
  expect(href).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//);
  expect(decodeURIComponent(href!.replace(/\+/g, ' '))).toContain(venue);
});
Then('they see {string}, {string} and {string} with {string}', async ({ page }, a: string, b: string, c: string, status: string) => {
  for (const child of [a, b, c]) await expect(guest(page, child)).toContainText(status);
});
Then('they can add the party to their calendar', async ({ page, world }) => {
  const href = await page.getByTestId('party-calendar').getAttribute('href');
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('text/calendar');
  const p = pw(world).party!;
  expect(await res.text()).toContain(`DTSTART;TZID=Europe/Madrid:${p.date.replace(/-/g, '')}T${p.time.replace(':', '')}00`);
});

Then('{string} shows {string} with {string}', async ({ page }, child: string, status: string, food: string) => {
  await expect(guest(page, child)).toContainText(`${status} · ${food}`);
  await expect(guest(page, child)).toHaveAttribute('data-food', food);
});
Then('{string} shows {string}', async ({ page }, child: string, status: string) => {
  await expect(guest(page, child)).toContainText(status);
});
Then('{string} still shows {string}', async ({ page }, child: string, status: string) => {
  await page.reload();
  await expect(guest(page, child)).toContainText(status);
  await expect(guest(page, child)).toHaveAttribute('data-status', 'pending');
});
Then('the food totals show {string} {int}', async ({ page }, food: string, n: number) => {
  await expect(page.locator(`[data-testid="party-food-total"][data-food="${food}"]`)).toHaveAttribute('data-n', String(n));
});
Then('{string} is listed as coming with {string}', async ({ page }, name: string, food: string) => {
  await expect(page.getByTestId('party-siblings')).toContainText(`${name} (${food})`);
  await expect(page.locator(`[data-testid="party-food-total"][data-food="${food}"]`)).toHaveAttribute('data-n', '1');
});
Then('the counts show {int} coming, {int} not coming and {int} waiting', async ({ page }, yes: number, no: number, pending: number) => {
  const c = page.getByTestId('party-counts');
  await expect(c).toHaveAttribute('data-yes', String(yes));
  await expect(c).toHaveAttribute('data-no', String(no));
  await expect(c).toHaveAttribute('data-pending', String(pending));
});
Then('they are asked to choose the food', async ({ page }) => {
  await expect(page.getByTestId('party-error')).toHaveText('Please choose the food.');
  // What they chose and wrote is still in the form, so an allergy note is not lost by forgetting the food.
  await expect(page.getByTestId('party-child')).not.toHaveValue('');
  await expect(page.getByRole('radio', { name: "Yes, we'll be there" })).toBeChecked();
  // Without JavaScript the page is loaded again and the note is gone: it says so, and does not claim the host has it.
  await page.goto(`${new URL(page.url()).pathname}?err=food`);
  await expect(page.getByTestId('party-not-sent')).toBeVisible();
  await expect(page.getByTestId('party-note-kept')).toHaveCount(0);
  expect((await page.goto(`${new URL(page.url()).pathname}?err=constructor`))!.status()).toBe(200);
});

Then('the party page does not show {string}', async ({ browser, world }, text: string) => {
  // A fresh visitor (any other parent with the link) must not see it anywhere on the page.
  const other = await newVisitor(browser, world.now);
  await other.goto(pw(world).partyUrl!);
  await expect(other.getByTestId('party-guests')).toBeVisible();
  expect(await other.content()).not.toContain(text);
  // Not even a parent who copies another family's "this device answered" cookie: every child's id is
  // printed in the page's own child list (independent review 2026-12-20, finding 1).
  const partyId = new URL(other.url()).pathname.split('/').pop()!;
  const ids = await other.locator('select[name="guest"] option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter((v) => v && v !== 'new'));
  expect(ids.length).toBeGreaterThan(0);
  for (const gid of ids) {
    await other.context().addCookies([{ name: `kiddu_party_${partyId}`, value: gid, domain: 'localhost', path: '/' }]);
    await other.goto(`${pw(world).partyUrl!}?g=${encodeURIComponent(gid)}`);
    expect(await other.content(), `posing as ${gid}`).not.toContain(text);
    await expect(other.getByTestId('party-note-clear'), `posing as ${gid}`).toHaveCount(0); // nor remove it
  }
  await other.context().close();
  // Answering again from a second phone (the other parent's, or anyone's) with the note
  // left empty must not erase what the family wrote, whether the child is picked from the list or typed
  // again as a new child (the review session's parallel fix 9594330 caught the name case).
  const send = async (pick: { id?: string; typed?: string }, parent = '', note = '') => {
    const phone = await newVisitor(browser, world.now);
    await phone.goto(pw(world).partyUrl!);
    if (pick.id) await phone.getByTestId('party-child').selectOption(pick.id);
    else { await phone.getByTestId('party-child').selectOption('new'); await phone.getByTestId('party-new-child').fill(pick.typed!); }
    await phone.getByRole('radio', { name: "Yes, we'll be there" }).check();
    await phone.getByTestId('party-food').selectOption(pw(world).party!.menu[0]);
    await phone.locator('input[name="parent"]').fill(parent);
    await phone.getByTestId('party-note').fill(note);
    await phone.getByTestId('party-send').click();
    await expect(phone.getByTestId('party-thanks')).toBeVisible();
    const gid = await phone.getByTestId('party-child').inputValue(); // this phone's child is chosen again
    // The phone now holds a valid "answered for this child" cookie, although anyone with the link can get one
    // by answering: it must never be shown the stored note or parent name, on this page or the next visit.
    for (const visit of ['after sending', 'next visit']) {
      if (visit === 'next visit') await phone.goto(pw(world).partyUrl!);
      for (const secret of [text, 'Peanut allergy', 'Marta']) expect(await phone.content(), `${visit}, blank answer from another phone`).not.toContain(secret);
    }
    await phone.context().close();
    return gid;
  };
  const leo = await send({ typed: 'Leo' }, 'Marta', 'Peanut allergy');
  const host = world.extra.host;
  const leoRow = async () => { await host.goto(pw(world).hostUrl!); return host.locator('[data-testid="host-guest"][data-child="Leo"]').innerText(); };
  const before = await leoRow();
  expect(before).toContain('Marta');
  expect(before).toContain('Peanut allergy');
  for (const gid of ids) await send({ id: gid }); // every child, so the one with the note too
  await send({ id: leo });
  await send({ typed: 'leo' });
  // Exactly the same row, note included, without the line that said who answered (now someone else did).
  const withoutName = (row: string) => row.split('\n').filter((l) => !l.includes('Marta')).join('\n');
  expect(withoutName(before)).not.toBe(before);
  expect(await leoRow(), 'after blank answers from other phones').toBe(withoutName(before));
  // The other parent writes a note of their own: the host sees both (review 2026-12-28, M1).
  await send({ id: leo }, 'Jordi', 'Picked up at 19:30');
  expect(await leoRow()).toContain('Peanut allergy · Picked up at 19:30');
});
Then('the host sees {string} next to {string}', async ({ world }, text: string, child: string) => {
  const host = world.extra.host;
  await host.goto(pw(world).hostUrl!);
  await expect(host.locator(`[data-testid="host-guest"][data-child="${child}"]`).getByTestId('host-note')).toHaveText(text);
  await fitsPhone(host); // with answers in the table
});

// ---------- Host ----------
Given('the host is logged in to the admin area', async ({ page }) => {
  await adminLogin(page);
  await expect(page.getByTestId('admin-dashboard')).toBeVisible();
});
When('the host creates a party for {string} turning {int} on {word} at {word} at {string}', async ({ world }, honoree: string, age: number, date: string, time: string, venue: string) => {
  (world as unknown as { newParty: NonNullable<PartyWorld['party']> }).newParty = { honoree, age, date, time, venue, menu: [], children: [] };
});
When('adds the food choices {string} and {string}', async ({ world }, a: string, b: string) => {
  (world as unknown as { newParty: NonNullable<PartyWorld['party']> }).newParty.menu = [a, b];
});
When('adds the invited child {string}', async ({ page, world }, child: string) => {
  const p = (world as unknown as { newParty: NonNullable<PartyWorld['party']> }).newParty;
  p.children = [child];
  await createViaHost(page, p, false); // already logged in by the Given
});
Then('the host gets a link to share and a ready WhatsApp message', async ({ page, world }) => {
  const link = await page.getByTestId('party-link').inputValue();
  expect(link).toMatch(/\/ca\/party\/[\w-]{8,}$/);
  await expect(page.getByTestId('party-whatsapp-text')).toHaveValue(new RegExp(link.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const wa = await page.getByTestId('party-whatsapp').getAttribute('href');
  expect(wa).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(decodeURIComponent(wa!.slice('https://wa.me/?text='.length))).toContain(link);
  pw(world).partyUrl = await shareLink(page);
});
Then('the party page shows {string} and {string}', async ({ browser, world }, title: string, child: string) => {
  const parent = await newVisitor(browser, world.now);
  await parent.goto(pw(world).partyUrl!);
  await expect(parent.getByTestId('party-title')).toHaveText(title);
  await expect(guest(parent, child)).toBeVisible();
});

When('someone who is not logged in opens the host page of the party', async ({ page, browser, world }) => {
  await ensureParty(browser, world);
  const res = await page.goto(pw(world).hostUrl!);
  pw(world).status = res?.status();
});

Given('the party ended more than {int} days ago', async ({ page, browser, world }, days: number) => {
  expect(days, 'matches config/site.yaml').toBe(site.parties.delete_days_after_party);
  await ensureParty(browser, world);
  const later = new Date(Date.parse(`${pw(world).party!.date}T12:00:00Z`) + (days + 1) * 864e5).toISOString().slice(0, 16);
  await page.context().addCookies([{ name: 'kiddu_now', value: later, domain: 'localhost', path: '/' }]);
});
