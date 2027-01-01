import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type BrowserContext, type Cookie, type Page } from '@playwright/test';

/**
 * UX guard: every page, on a phone, in light and dark mode and all three languages.
 * - no sideways scrolling, even on a 320px phone in the longest language (Catalan);
 * - nothing a finger taps is smaller than 44×44 px (Apple's minimum), except links inside sentences;
 * - no serious or critical accessibility problems (axe-core: contrast, labels, roles…).
 * Started from the 2026-12-19 sweep; a failure prints the page and the elements at fault.
 */
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const ADMIN_KEY = 'test-admin-key';
const NOW = '2026-11-11T10:00';

let cookies: Cookie[] = [];
const ids: Record<string, string> = {};

async function form(ctx: BrowserContext, path: string, data: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>) {
  const r = await ctx.request.post(path, { multipart: data, maxRedirects: 0 });
  return r.headers()['location'] ?? '';
}

test.beforeAll(async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL });
  await ctx.addCookies([{ name: 'kiddu_now', value: NOW, url: baseURL! }, { name: 'kiddu_weather', value: 'dry', url: baseURL! }]);
  await form(ctx, '/api/admin/login', { key: ADMIN_KEY, lang: 'en' });
  ids.group = /created=([\w-]+)/.exec(await form(ctx, '/api/groups', { name: 'UX guard class', lang: 'en' }))?.[1] ?? '';
  const page = await ctx.newPage();
  await page.goto(`/en/groups/new?created=${ids.group}`);
  ids.invite = /\/g\/([\w-]+)/.exec(await page.getByTestId('invite-url').inputValue())?.[1] ?? '';
  await form(ctx, '/api/join', { invite: ids.invite, firstName: 'Marta', ages: '4, 7', lang: 'en' });
  ids.plan = /\/p\/([\w-]+)/.exec(await form(ctx, '/api/plans', { item: 'p-park', date: '2026-11-14', time: '11:00', note: 'Bring a ball', group: ids.group, lang: 'en' }))?.[1] ?? '';
  ids.party = /party\/([\w-]+)\/host/.exec(await form(ctx, '/api/party', {
    lang: 'en', honoree: 'Laia', age: '7', date: '2027-01-15', time: '17:30', end: '19:30', venue: 'Salting Rubí', address: 'Carrer de Test 1, Rubí',
    children: 'Ana\nPau\nJúlia', hostName: 'Assel', rsvpBy: '2027-01-08', message: 'Bring grip socks', menu: 'Pizza\nPasta',
    image: { name: 'card.png', mimeType: 'image/png', buffer: readFileSync('tests/fixtures/images/invitation.png') },
  }))?.[1] ?? '';
  for (const [k, v] of Object.entries(ids)) expect(v, `seed ${k}`).not.toBe('');
  cookies = await ctx.cookies();
  await ctx.close();
});

const pages = () => [
  '', '/hola', '/privacy', '/item/p-park', '/plan/new?item=p-park', `/p/${ids.plan}`, '/create', '/create/birthday', `/party/${ids.party}`, `/party/${ids.party}/host`,
  '/me', '/class', `/class/${ids.group}`, `/g/${ids.invite}`, '/casals', '/casals/plan',
  '/admin', '/admin/queue', '/admin/items', '/admin/runs', '/admin/parties', `/admin/parties/${ids.party}`, '/groups/new',
];

async function phone(browser: Browser, baseURL: string, width: number, colorScheme: 'light' | 'dark'): Promise<Page> {
  const ctx = await browser.newContext({ baseURL, viewport: { width, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, colorScheme, reducedMotion: 'reduce' });
  await ctx.addCookies(cookies);
  return ctx.newPage();
}

async function open(page: Page, url: string) {
  const r = await page.goto(url, { waitUntil: 'networkidle' });
  expect(r?.status(), `${url} loads`).toBe(200);
  // Collapsed sections are part of the page too: open them so their contents are checked.
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
}

test('no page scrolls sideways on a 320px phone (Catalan)', async ({ browser, baseURL }) => {
  const page = await phone(browser, baseURL!, 320, 'light');
  const problems: string[] = [];
  for (const p of pages()) {
    await open(page, `/ca${p}`);
    const wide = await page.evaluate(() => {
      const W = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth <= W) return [];
      return [...document.querySelectorAll('body *')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.right > W + 1 && !el.closest('.leaflet-container') && !el.closest('[data-scroll-x]');
      }).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.textContent ?? '').trim().slice(0, 30)}" ends at ${Math.round(el.getBoundingClientRect().right)}px`);
    });
    if (wide.length) problems.push(`/ca${p}: ${wide.join('; ')}`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

test('buttons and controls are at least 44×44 px, text links at least 24 px tall', async ({ browser, baseURL }) => {
  // Controls: Apple's 44 pt minimum. Text links: WCAG 2.2 AA target size (24 px); links inside a sentence are exempt.
  const page = await phone(browser, baseURL!, 375, 'light');
  const problems: string[] = [];
  for (const p of pages()) {
    await open(page, `/en${p}`);
    const small = await page.evaluate(() => [...document.querySelectorAll('a, button, select, summary, input[type=checkbox], input[type=radio], [role=button]')].flatMap((el) => {
      const target = el.matches('input') ? (el.closest('label') ?? el) : el;
      const r = target.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width === 0 || s.visibility === 'hidden' || el.closest('.leaflet-container')) return [];
      const textLink = el.matches('a') && !el.matches('.btn, .chip, .mainnav a, .langs a, .brand, .back, .fab-create');
      if (textLink && el.parentElement && /\S/.test([...el.parentElement.childNodes].filter((n) => n !== el).map((n) => n.textContent).join(''))) return []; // inside a sentence
      const min = textLink ? 24 : 44;
      const tooSmall = r.height < min - 0.5 || (!textLink && r.width < 44 - 0.5);
      return tooSmall ? [`${el.tagName.toLowerCase()} "${((el as HTMLElement).innerText || el.getAttribute('aria-label') || '').trim().split('\n')[0].slice(0, 24)}" ${Math.round(r.width)}×${Math.round(r.height)}`] : [];
    }));
    if (small.length) problems.push(`/en${p}: ${[...new Set(small)].join('; ')}`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

for (const [lang, scheme] of [['en', 'light'], ['es', 'dark']] as const) {
  test(`no serious accessibility problems (${lang}, ${scheme} mode)`, async ({ browser, baseURL }) => {
    const page = await phone(browser, baseURL!, 375, scheme);
    const problems: string[] = [];
    for (const p of pages()) {
      await open(page, `/${lang}${p}`);
      await page.addScriptTag({ content: AXE });
      const found = await page.evaluate(async () => {
        const w = window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[]; any: { message: string }[] }[] }[] }> } };
        const r = await w.axe.run({ exclude: [['.leaflet-container']] }, { resultTypes: ['violations'] });
        return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 2).map((n) => `${n.target.join(' ')}${n.any[0]?.message ? ` (${n.any[0].message.slice(0, 90)})` : ''}`).join(' | ')}`);
      });
      if (found.length) problems.push(`/${lang}${p}: ${found.join(' || ')}`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}
