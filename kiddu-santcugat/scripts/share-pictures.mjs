// Makes public/og-<lang>.png (the picture WhatsApp shows for the home page) and the app icons. Run after changing lib/intro-text.ts or lib/logo.ts:
// node --experimental-strip-types scripts/share-pictures.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import { INTRO } from '../lib/intro-text.ts';
import { appIcon, tabIcon, wordmark } from '../lib/logo.ts';
const font = (f) => 'data:font/woff2;base64,' + fs.readFileSync('./node_modules/@fontsource-variable/space-grotesk/files/' + f).toString('base64');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const [l, d] of Object.entries(INTRO)) {
  await p.setContent(`<style>@font-face{font-family:G;src:url(${font('space-grotesk-latin-wght-normal.woff2')});font-weight:300 700}
  *{box-sizing:border-box;margin:0}body{width:1200px;height:630px;padding:64px 72px;color:#eef0ff;font-family:G,sans-serif;background:radial-gradient(60% 80% at 100% 0,#6b2a6e,transparent 70%),radial-gradient(70% 90% at 0 100%,#3d34a8,transparent 70%),#0d1124;display:flex;flex-direction:column;justify-content:space-between}
  .b svg{height:58px;display:block}h1{font-size:${l === 'en' ? 104 : 86}px;line-height:1.02;letter-spacing:-.045em;text-wrap:balance}h1 span{display:block;color:#7fe3f5}p{font-size:32px;color:#cdd2f2}</style>
  <div class=b>${wordmark('#eef0ff')}</div><h1>${d.title}<span>${d.titleAccent}</span></h1><p>${d.whoAccent}</p>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: './public/og-' + l + '.png' });
}
fs.writeFileSync('./public/icon.svg', tabIcon());
await p.setViewportSize({ width: 180, height: 180 });
await p.setContent(`<style>body{margin:0}svg{display:block;width:180px}</style>${appIcon()}`);
await p.screenshot({ path: './public/apple-touch-icon.png' });
await b.close();
