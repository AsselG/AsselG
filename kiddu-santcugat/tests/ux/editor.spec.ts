import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Independent review round 8: an editor decides on what they see, not on what the source said yesterday (M1); m8. */
const S = '.test-store', file = (id: string) => `${S}/${encodeURIComponent(`draft:${id}`)}.json`;
const draft = (id: string, o: Record<string, unknown> = {}, start = '2027-01-05T11:00') => ({
  id, key: id, status: 'pending', evidence: { title: null, date: null, price: null, age: null, place: null }, issues: [], confidence: 1, model: 'feed', runId: 'x',
  createdAt: '2026-11-10T04:00', updatedAt: '2026-11-10T04:00', sources: [{ sourceId: 'x', url: 'https://example.org/feed', excerpt: `Contes ${start}`, fetchedAt: '2026-11-10T04:00', facts: start, says: { start, placeName: 'Plaça de Prova', lat: 41.47, lng: 2.08 } }],
  item: { id, type: 'event', status: 'draft', title: { ca: `Contes ${id}` }, originalLanguage: 'ca', themes: ['fun'], price: 0, indoor: true, lat: 41.47, lng: 2.08, placeName: 'Plaça de Prova', town: 'Sant Cugat del Vallès', start, sourceUrl: 'https://example.org/x', lastChecked: '2026-11-10' }, ...o,
});
const put = (d: { id: string } & Record<string, unknown>) => { mkdirSync(S, { recursive: true }); writeFileSync(file(d.id), JSON.stringify(d)); };
const isPublic = (id: string) => { const f = `${S}/${encodeURIComponent('catalogue:items')}.json`; return existsSync(f) && readFileSync(f, 'utf8').includes(`"s-${id}"`); };
const open = async (page: Page, id: string) => {
  await page.request.post('/api/admin/login', { form: { key: 'test-admin-key', lang: 'en' } });
  await page.goto(`/en/admin/queue/${id}`);
};

test.use({ actionTimeout: 15_000, navigationTimeout: 20_000 }); // a refused button fails in seconds, not when the whole test times out

test('a page opened before the source changed does not publish the old facts', async ({ page }) => {
  const id = `old${Date.now()}`; put(draft(id)); await open(page, id);
  put(draft(id, {}, '2027-01-05T17:00')); // the morning job
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByTestId('admin-error')).toContainText('changed'); await expect(page.getByTestId('admin-error')).toContainText('11:00');
  expect(isPublic(id)).toBe(false);
  await expect(page.locator('#start'), 'the new time, to decide again').toHaveValue('2027-01-05T17:00');
  await page.getByRole('button', { name: 'Publish' }).click(); await page.waitForURL(/\/admin\/queue$/);
  expect(isPublic(id)).toBe(true);
});

test('saving from an old page does not bring the old facts back either', async ({ page }) => {
  const id = `save${Date.now()}`; put(draft(id)); await open(page, id);
  put(draft(id, { sources: [{ ...draft(id).sources[0], excerpt: "Avís (28/12/2026): L'acte s'anul·la!", facts: 'x' }] }));
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByTestId('admin-error')).toContainText('changed');
  expect(JSON.parse(readFileSync(file(id), 'utf8')).edited).toBeUndefined();
});

test('an event its source calls cancelled is published only after confirming', async ({ page }) => {
  const id = `can${Date.now()}`; put(draft(id, { status: 'withdrawn', cancelledBy: ['https://example.org/feed'] })); await open(page, id);
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByTestId('admin-error')).toContainText('cancelled'); expect(isPublic(id)).toBe(false);
  await page.getByLabel(/I checked/).check(); await page.getByRole('button', { name: 'Publish' }).click(); await page.waitForURL(/\/admin\/queue$/);
  expect(isPublic(id)).toBe(true);
});

test('asked again: both versions are shown and one must be chosen', async ({ page }) => {
  const id = `two${Date.now()}`, d = draft(id, { edited: true, issues: ['Check: changed at the source after you decided'] }), src = { ...d.sources[0], excerpt: 'Contes 17:00', facts: 'x', says: { ...d.sources[0].says, start: '2027-01-05T17:00' } };
  put(draft(id, { edited: true })); await open(page, id);
  put({ ...d, sources: [src] }); // moved from 11:00 to 17:00 while the page was open
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByTestId('admin-error')).toContainText('now: 2027-01-05 17:00');
  await page.getByRole('button', { name: 'Publish' }).click(); // the browser asks to choose
  await page.waitForTimeout(300); expect(isPublic(id)).toBe(false);
  await page.locator('form[action="/api/admin/draft"]').evaluate((f) => { (f as HTMLFormElement).noValidate = true; }); // and so does the server
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByTestId('admin-error')).toContainText('Choose'); expect(isPublic(id)).toBe(false);
  await page.getByTestId('difference').getByLabel(/2027-01-05 17:00/).check();
  await page.getByRole('button', { name: 'Publish' }).click(); await page.waitForURL(/\/admin\/queue$/);
  const items = JSON.parse(readFileSync(`${S}/${encodeURIComponent('catalogue:items')}.json`, 'utf8'));
  expect(items[`s-${id}`].start).toBe('2027-01-05T17:00');
});

test('cancelled events can be found, and a published one is not changed with "Save draft"', async ({ page }) => {
  const id = `off${Date.now()}`; put(draft(id, { status: 'withdrawn', cancelledBy: ['https://example.org/feed'] })); await open(page, id);
  await page.goto('/en/admin/queue'); await page.getByRole('link', { name: /Taken off by the source/ }).click();
  await expect(page.locator(`[data-title="Contes ${id}"]`)).toContainText('cancelled');
  put(draft(id, { status: 'published' })); await page.goto(`/en/admin/queue/${id}`);
  await expect(page.getByRole('button', { name: 'Save draft' })).toHaveCount(0); await expect(page.getByTestId('live-note')).toBeVisible();
});

/** Independent review round 10. */
const item = (id: string) => JSON.parse(readFileSync(`${S}/${encodeURIComponent('catalogue:items')}.json`, 'utf8'))[`s-${id}`];
const publish = (page: Page) => page.getByRole('button', { name: 'Publish' }).click();
const known = JSON.parse(readFileSync('tests/fixtures/places.json', 'utf8')) as { id: string; name: string; address: string; lat: number; lng: number }[];
const atKnown = (id: string, o: Record<string, unknown> = {}) => { const d = draft(id, o), p = { placeName: known[1].name, address: known[1].address, lat: known[1].lat, lng: known[1].lng }; Object.assign(d.item, p); Object.assign(d.sources[0].says, p); return d; };

test('the place the editor types is the place that is published (M1)', async ({ page }) => {
  const id = `pl${Date.now()}`; put(atKnown(id)); await open(page, id);
  await expect(page.locator('#knownPlace'), 'the list still says the old place').toHaveValue(known[1].id);
  await page.locator('#placeName').fill('Teatre Nou'); await publish(page);
  await expect(page.getByTestId('admin-error'), 'the point is still the old one').toContainText('belong together'); expect(isPublic(id)).toBe(false);
  await page.locator('#placeName').fill('Teatre Nou'); await page.locator('#address').fill('Carrer Nou 1'); await page.locator('#lat').fill('41.47'); await page.locator('#lng').fill('2.06');
  await publish(page); await expect(page.getByTestId('admin-error'), 'the town is still the old one (round 12, m4)').toContainText('belong together'); expect(isPublic(id)).toBe(false);
  await page.locator('#placeName').fill('Teatre Nou'); await page.locator('#address').fill('Carrer Nou 1'); await page.locator('#lat').fill('41.47'); await page.locator('#lng').fill('2.06'); await page.getByLabel(/belong together/).check();
  await publish(page); await page.waitForURL(/\/admin\/queue$/);
  expect(item(id)).toMatchObject({ placeName: 'Teatre Nou', address: 'Carrer Nou 1', lat: 41.47, lng: 2.06 });
});

test('another known place, a corrected name with the same point, and both at once', async ({ page }) => {
  const id = `kp${Date.now()}`; put(atKnown(id)); await open(page, id);
  await page.locator('#knownPlace').selectOption(known[2].id); await page.locator('#placeName').fill('Teatre Nou'); await publish(page);
  await expect(page.getByTestId('admin-error')).toContainText('list'); expect(isPublic(id)).toBe(false);
  await page.locator('#knownPlace').selectOption(known[2].id); await publish(page); await page.waitForURL(/\/admin\/queue$/);
  expect(item(id)).toMatchObject({ placeName: known[2].name, lat: known[2].lat, lng: known[2].lng });
  await open(page, id); await page.locator('#placeName').fill('Teatre, sala 2'); await page.getByTestId('difference').getByLabel(/^The draft/).check(); await page.getByLabel(/belong together/).check(); await publish(page); await page.waitForURL(/\/admin\/queue$/);
  expect(item(id)).toMatchObject({ placeName: 'Teatre, sala 2', lat: known[2].lat });
});

test('typing a time and choosing the source at once: nothing is lost silently', async ({ page }) => {
  const id = `bo${Date.now()}`, d = draft(id, { edited: true }); d.sources[0].says.start = '2027-01-05T17:00'; put(d); await open(page, id);
  await page.locator('#start').fill('2027-01-05T18:00'); await page.getByTestId('difference').getByLabel(/17:00/).check(); await publish(page);
  await expect(page.getByTestId('admin-error')).toContainText('both'); expect(isPublic(id)).toBe(false);
  await page.locator('#start').fill('2027-01-05T18:00'); await page.getByTestId('difference').getByLabel(/^The draft/).check(); await publish(page); await page.waitForURL(/\/admin\/queue$/);
  expect(item(id).start).toBe('2027-01-05T18:00');
});

test('no event without a day, or that ends before it starts', async ({ page }) => {
  const id = `da${Date.now()}`; put(draft(id)); await open(page, id);
  await page.locator('#start').fill(''); await publish(page); await expect(page.getByTestId('admin-error')).toContainText('starts'); expect(isPublic(id)).toBe(false);
  await page.locator('#end').fill('2027-01-04T10:00'); await publish(page); await expect(page.getByTestId('admin-error')).toContainText('starts'); expect(isPublic(id)).toBe(false);
});

test('a published event is not half changed when Publish is refused (m4, m8)', async ({ page }) => {
  const id = `ha${Date.now()}`, d = draft(id, { edited: true, confirmed: true, cancelledBy: ['https://example.org/feed'] }); put(d); await open(page, id);
  await page.getByLabel(/I checked/).check(); await publish(page); await page.waitForURL(/\/admin\/queue$/); const before = readFileSync(file(id), 'utf8');
  await open(page, id); await page.locator('#start').fill('2027-01-05T18:00'); await publish(page);
  await expect(page.getByTestId('admin-error')).toContainText('Families still see'); expect(readFileSync(file(id), 'utf8')).toBe(before); expect(item(id).start).toBe('2027-01-05T11:00');
  const seen = await page.locator('input[name="seen"]').inputValue();
  const r = await page.request.post('/api/admin/draft', { maxRedirects: 0, form: { lang: 'en', id, seen, action: 'save', title: 'Altre' } });
  expect(r.headers()['location']).toContain('error=live'); expect(readFileSync(file(id), 'utf8')).toBe(before);
});

test('the review page is readable in the dark, and marks what is new in the text (m2, m7)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const id = `dk${Date.now()}`, d = draft(id, { edited: true }); d.sources[0].excerpt = 'Conta contes. Nou horari: 17 h'; put({ ...d, read: { [d.sources[0].url]: 'Conta contes. Porteu coixí.' }, decided: {} }); await open(page, id);
  await expect(page.getByTestId('source-text').locator('mark')).toHaveText('Nou horari: 17 h'); await expect(page.getByTestId('text-removed')).toContainText('Porteu coixí');
  const ratio = await page.getByTestId('source-text').locator('mark').evaluate((m) => {
    const c = (x: string) => { const [r, g, b] = x.match(/[\d.]+/g)!.map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const s = getComputedStyle(m), a = c(s.color), b = c(s.backgroundColor); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(ratio).toBeGreaterThan(4.5);
});

/** Independent review round 11. */
const said = async (page: Page, id: string, text: string | RegExp) => { await publish(page); await expect(page.getByTestId('admin-error')).toContainText(text); expect(isPublic(id)).toBe(false); };
const belongs = (page: Page) => page.getByLabel(/belong together/);

test('any part of the place that is changed alone is questioned (M2)', async ({ page }) => {
  const id = `ad${Date.now()}`; put(draft(id)); await open(page, id); // the source gave no address
  for (const [field, value] of [['#address', 'Carrer Major, 3'], ['#town', 'Rubí'], ['#placeName', 'Teatre'], ['#lat', '41.49']]) { await page.locator(field).fill(value); await said(page, id, 'belong together'); }
  await page.locator('#placeName').fill('Teatre'); await page.locator('#lat').fill('41.4702'); await said(page, id, 'belong together'); // the old point, 20 metres on
  await page.locator('#address').fill('Carrer Major, 3'); await belongs(page).check(); await publish(page); await page.waitForURL(/\/admin\/queue$/);
  expect(item(id)).toMatchObject({ address: 'Carrer Major, 3', lat: 41.47 });
  const it2 = `ae${Date.now()}`; put(atKnown(it2)); await open(page, it2); // a new name and point beside the old address
  await page.locator('#placeName').fill('Teatre'); await page.locator('#lat').fill('41.49'); await said(page, it2, 'belong together');
});

test('what cannot be used is refused, not dropped (m2)', async ({ page }) => {
  const id = `va${Date.now()}`; put(draft(id)); await open(page, id); await page.locator('form[action="/api/admin/draft"]').evaluate((f) => { (f as HTMLFormElement).noValidate = true; });
  for (const [field, value] of [['#price', '600'], ['#ageMin', '120'], ['#title', ''], ['#lng', '20.8'], ['#lng', ''], ['#bookingUrl', 'www.example.org']]) {
    await page.locator('form[action="/api/admin/draft"]').evaluate((f) => { (f as HTMLFormElement).noValidate = true; }); await page.locator(field).fill(value); await said(page, id, 'cannot be used');
  }
  await page.locator('#ageMin').fill('12'); await page.locator('#ageMax').fill('6'); await said(page, id, 'cannot be used');
  await page.locator('#ageMin').fill('18'); await publish(page); await page.waitForURL(/\/admin\/queue$/); expect(item(id).ageMin).toBe(18);
});

test('a new day for the start does not stretch the event to the old end', async ({ page }) => {
  const id = `en${Date.now()}`, d = draft(id); (d.item as Record<string, unknown>).end = '2027-01-05T13:00'; put({ ...d, sources: [{ ...d.sources[0], says: undefined }] }); await open(page, id);
  await page.locator('#start').fill('2027-01-04T17:00'); await said(page, id, 'Ends');
  await page.locator('#end').fill('2027-01-06T13:00'); await said(page, id, 'Ends'); // the other way round
  await page.locator('#start').fill('2027-01-04T17:00'); await page.locator('#end').fill(''); await publish(page); await page.waitForURL(/\/admin\/queue$/); expect(item(id).start).toBe('2027-01-04T17:00');
});

test('a source that is no longer read is not called "the source now" (M3)', async ({ page }) => {
  const id = `un${Date.now()}`, d = draft(id, { edited: true, unread: true }); d.sources[0].says.start = '2027-01-05T17:00'; put(d); await open(page, id);
  await expect(page.getByTestId('unread')).toBeVisible(); await expect(page.getByTestId('difference')).toContainText('no longer read'); await expect(page.getByTestId('difference')).not.toContainText('The source now');
});

test('on a phone the day, the time and the place can be read whole', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 }); const id = `ph${Date.now()}`; put(draft(id)); await open(page, id);
  for (const f of ['#start', '#end', '#placeName', '#address']) expect((await page.locator(f).boundingBox())!.width, f).toBeGreaterThan(230);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

/** Independent review round 12. */
test('a long text from the source stays whole, a too long one that is typed is refused (m3)', async ({ page }) => {
  const id = `lo${Date.now()}`, d = draft(id), long = 'Sala infantil de la Biblioteca Central Gabriel Ferrater, a la plaça de la Vila, edifici nou de la segona planta', title = `Contes ${'molt '.repeat(28)}llargs`, link = `https://example.org/${'a'.repeat(320)}`;
  Object.assign(d.item, { placeName: long, address: `${long}, ${long}`, title: { ca: title }, bookingUrl: link }); put({ ...d, sources: [{ ...d.sources[0], says: undefined }] }); await open(page, id);
  await publish(page); await page.waitForURL(/\/admin\/queue$/); expect(item(id)).toMatchObject({ placeName: long, address: `${long}, ${long}`, title: { ca: title }, bookingUrl: link });
  const two = `lt${Date.now()}`; put(draft(two)); await open(page, two);
  for (const [f, v] of [['#title', 'x'.repeat(121)], ['#summary', 'x'.repeat(301)], ['#placeName', long], ['#address', 'x'.repeat(121)], ['#town', 'x'.repeat(61)], ['#bookingUrl', link]]) { await page.locator(f).fill(v); await said(page, two, 'too long'); }
  await page.locator('#reason').fill('x'.repeat(200)); await page.getByRole('button', { name: 'Reject' }).click(); await page.waitForURL(/\/admin\/queue$/);
});

test('a new name and point beside the old town is questioned, also when it had no point (m4)', async ({ page }) => {
  const id = `to${Date.now()}`; put(draft(id)); await open(page, id);
  await page.locator('#placeName').fill('Teatre La Sala'); await page.locator('#lat').fill('41.49'); await page.locator('#lng').fill('2.03'); await said(page, id, 'belong together');
  await page.locator('#placeName').fill('Teatre La Sala'); await page.locator('#lat').fill('41.49'); await page.locator('#lng').fill('2.03'); await page.locator('#town').fill('Rubí'); await publish(page); await page.waitForURL(/\/admin\/queue$/); expect(item(id).town).toBe('Rubí');
  const none = `tn${Date.now()}`, d = draft(none); Object.assign(d.item, { lat: null, lng: null }); put({ ...d, sources: [{ ...d.sources[0], says: undefined }] }); await open(page, none);
  await page.locator('#lat').fill('41.49'); await page.locator('#lng').fill('2.03'); await said(page, none, 'belong together');
  await page.locator('#lat').fill('41.49'); await page.locator('#lng').fill('2.03'); await belongs(page).check(); await publish(page); await page.waitForURL(/\/admin\/queue$/); expect(item(none)).toMatchObject({ lat: 41.49, lng: 2.03 });
});

test('a known place from the list brings its town', async ({ page }) => {
  const id = `kt${Date.now()}`, d = draft(id); Object.assign(d.item, { town: 'Rubí' }); put({ ...d, sources: [{ ...d.sources[0], says: undefined }] }); await open(page, id);
  await page.locator('#knownPlace').selectOption(known[2].id); await publish(page); await page.waitForURL(/\/admin\/queue$/); expect(item(id)).toMatchObject({ placeName: known[2].name, town: 'Sant Cugat del Vallès' });
});

test('a new first day beside the old end is questioned for any event with an end (m5)', async ({ page }) => {
  const id = `mu${Date.now()}`, d = draft(id, {}, '2027-01-05T22:00'); Object.assign(d.item, { end: '2027-01-06T01:00' }); put({ ...d, sources: [{ ...d.sources[0], says: undefined }] }); await open(page, id);
  await page.locator('#start').fill('2027-01-04T22:00'); await said(page, id, 'Ends');
  await page.locator('#start').fill('2027-01-04T22:00'); await page.getByLabel(/other day is still right/).check(); await publish(page); await page.waitForURL(/\/admin\/queue$/); expect(item(id)).toMatchObject({ start: '2027-01-04T22:00', end: '2027-01-06T01:00' });
});

test('no plan for an event that is over', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'kiddu_now', value: '2026-11-15T09:00', url: baseURL! }]); // the concert was on the 14th
  await page.goto('/en/plan/new?item=e-concert-sat');
  await expect(page.getByTestId('plan-over')).toBeVisible(); await expect(page.getByRole('button', { name: 'Create plan' })).toHaveCount(0);
  const r = await page.request.post('/api/plans', { maxRedirects: 0, form: { lang: 'en', item: 'e-concert-sat', date: '2026-11-15', time: '10:00', name: 'Ana' } });
  expect(r.headers()['location']).not.toContain('/p/');
});
