// Round 5 probe: requests, cookies, headers, phone width and location, on /<lang> and /<lang>/privacy. Local only.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.argv[2] ?? 'http://localhost:3200';
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(BASE)) throw new Error('local servers only');
const browser = await chromium.launch();
for (const lang of ['ca', 'es', 'en']) for (const path of ['', '/privacy']) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: { latitude: 41.39, longitude: 2.17 } });
  const p = await ctx.newPage(), hosts = new Set(), sent = [];
  p.on('request', (r) => { const u = new URL(r.url()); if (u.origin !== BASE) hosts.add(u.host); sent.push(r.url() + (r.postData() ?? '')); });
  const res = await p.goto(`/${lang}${path}`);
  await p.waitForTimeout(1200);
  const tiles = sent.filter((u) => u.includes('tile.')).length;
  let near = '';
  if (!path) { await p.locator('.filters button').click(); await p.waitForTimeout(1200); near = ` | after "Near me": new tile requests ${sent.filter((u) => u.includes('tile.')).length - tiles}, coordinates sent: ${sent.some((u) => /41\.39|2\.17\b/.test(u))}`; }
  const width = await p.evaluate(() => document.documentElement.scrollWidth);
  const storage = await p.evaluate(() => localStorage.length + sessionStorage.length);
  console.log(`/${lang}${path} ${res.status()} width ${width} cookies ${(await ctx.cookies()).length} storage ${storage} other hosts [${[...hosts]}] tiles ${tiles}${near} | cache "${res.headers()['cache-control']}"`);
  await ctx.close();
}
await browser.close();
