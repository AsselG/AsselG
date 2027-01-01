// Makes the pictures of /hola: node --experimental-strip-types scripts/demo-video/pictures.mjs <shots folder> <stills folder with ca-2.9.jpg …>
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import { ADVERT } from '../../lib/advert-text.ts';
import { friend, wordmark } from '../../lib/logo.ts';

const [shots, stills] = process.argv.slice(2), root = new URL('../../', import.meta.url).pathname, out = `${root}public/hola/`;
const b64 = (f) => fs.readFileSync(f).toString('base64'), font = `data:font/woff2;base64,${b64(`${root}node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2`)}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage();
/** Part of a picture as WebP. */
const cut = async (file, to, [x, y, w, h], width, q = .84) => {
  const url = await page.evaluate(async ([src, x, y, w, h, width, q]) => {
    const i = new Image(); i.src = src; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width, height: Math.round(width * h / w) });
    c.getContext('2d').drawImage(i, x, y, w, h, 0, 0, c.width, c.height); return c.toDataURL('image/webp', q);
  }, [`data:image/jpeg;base64,${b64(file)}`, x, y, w, h, width, q]);
  fs.writeFileSync(out + to, Buffer.from(url.split(',')[1], 'base64'));
};
for (const [lang, d] of Object.entries(ADVERT)) {
  const spots = JSON.parse(fs.readFileSync(`${shots}/${lang}/spots.json`, 'utf8')), K = 3, size = [358 * K, 340 * K];
  await cut(`${stills}/${lang}-2.9.jpg`, `poster-${lang}.webp`, [0, 0, 1080, 1920], 720);
  await cut(`${shots}/${lang}/plan.jpg`, `plan-${lang}.webp`, [16 * K, (spots.plan.going[1] - 11) * K, 358 * K, 312 * K], 1074);
  await cut(`${shots}/${lang}/invite.jpg`, `party-${lang}.webp`, [16 * K, spots.invite.card[1] * K, ...size], 1074);
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(`<style>@font-face{font-family:G;src:url(${font});font-weight:300 700}*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#5b4cf0;font-family:G;position:relative;overflow:hidden}
  .s{position:absolute;left:64px;top:60px;background:#fff;color:#0d1124;border-radius:56px 56px 56px 12px;padding:30px 48px 42px;transform:rotate(-2deg);font-weight:700;font-size:${Math.min(112, 1120 / Math.max(...d.ask.map((l) => l.length)))}px;letter-spacing:-.05em;line-height:.98;white-space:nowrap}
  .k{position:absolute;left:64px;bottom:-40px;width:250px;transform:rotate(-6deg)}.b{position:absolute;right:-40px;bottom:-70px;width:500px;transform:rotate(3deg)}.w{position:absolute;left:366px;bottom:62px;width:300px}svg{display:block;width:100%}</style>
  <div class=b>${friend('#fff', '#3f31c4', -3)}</div><div class=k>${friend('#67e8f9', '#0d1124', 1)}</div><div class=s>${d.ask.join('<br>')}</div><div class=w>${wordmark('#fff')}</div>`);
  await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${out}share-${lang}.png` });
}
await browser.close();
