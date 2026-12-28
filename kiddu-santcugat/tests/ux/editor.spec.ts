import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Independent review round 8: an editor decides on what they see, not on what the source said yesterday (M1); m8. */
const S = '.test-store', file = (id: string) => `${S}/${encodeURIComponent(`draft:${id}`)}.json`;
const draft = (id: string, o: Record<string, unknown> = {}, start = '2027-01-05T11:00') => ({
  id, key: id, status: 'pending', evidence: { title: null, date: null, price: null, age: null, place: null }, issues: [], confidence: 1, model: 'feed', runId: 'x',
  createdAt: '2026-11-10T04:00', updatedAt: '2026-11-10T04:00', sources: [{ sourceId: 'x', url: 'https://example.org/feed', excerpt: `Contes ${start}`, fetchedAt: '2026-11-10T04:00', facts: start }],
  item: { id, type: 'event', status: 'draft', title: { ca: `Contes ${id}` }, originalLanguage: 'ca', themes: ['fun'], price: 0, indoor: true, lat: 41.47, lng: 2.08, placeName: 'Plaça de Prova', town: 'Sant Cugat del Vallès', start, sourceUrl: 'https://example.org/x', lastChecked: '2026-11-10' }, ...o,
});
const put = (d: { id: string }) => { mkdirSync(S, { recursive: true }); writeFileSync(file(d.id), JSON.stringify(d)); };
const isPublic = (id: string) => { const f = `${S}/${encodeURIComponent('catalogue:items')}.json`; return existsSync(f) && readFileSync(f, 'utf8').includes(`"s-${id}"`); };
const open = async (page: Page, id: string) => {
  await page.request.post('/api/admin/login', { form: { key: 'test-admin-key', lang: 'en' } });
  await page.goto(`/en/admin/queue/${id}`);
};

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

test('no plan for an event that is over', async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: 'kiddu_now', value: '2026-11-15T09:00', url: baseURL! }]); // the concert was on the 14th
  await page.goto('/en/plan/new?item=e-concert-sat');
  await expect(page.getByTestId('plan-over')).toBeVisible(); await expect(page.getByRole('button', { name: 'Create plan' })).toHaveCount(0);
  const r = await page.request.post('/api/plans', { maxRedirects: 0, form: { lang: 'en', item: 'e-concert-sat', date: '2026-11-15', time: '10:00', name: 'Ana' } });
  expect(r.headers()['location']).not.toContain('/p/');
});
