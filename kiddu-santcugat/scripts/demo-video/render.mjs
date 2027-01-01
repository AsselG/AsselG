// Films stage.html: node scripts/demo-video/render.mjs <shots folder> <out folder> [seconds,for,stills]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';

const [shots, out, stills] = process.argv.slice(2), here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..'), FPS = 30;
mkdirSync(out, { recursive: true });
const font = (f) => path.join(root, 'node_modules/@fontsource-variable', f);
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x').pathname;
  const file = u === '/' ? path.join(here, 'stage.html') : u === '/fonts/grotesk.woff2' ? font('space-grotesk/files/space-grotesk-latin-wght-normal.woff2') : u === '/fonts/inter.woff2' ? font('inter/files/inter-latin-wght-normal.woff2') : path.join(shots, path.normalize(u.replace('/shots/', '')));
  try { r.setHeader('content-type', u === '/' ? 'text/html' : u.endsWith('.png') ? 'image/png' : u.endsWith('.jpg') ? 'image/jpeg' : u.endsWith('.json') ? 'application/json' : 'font/woff2'); r.end(readFileSync(file)); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`, browser = await chromium.launch();
await Promise.all((process.env.LANGS ?? 'ca,es,en').split(',').map(async (lang) => {
  const page = await (await browser.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  page.on('pageerror', (e) => { console.error(lang, e.message); process.exit(1); });
  await page.goto(`${url}?lang=${lang}`); await page.waitForFunction('ready === true');
  const shot = async (t) => { await page.evaluate((x) => frame(x), t); return page.screenshot({ type: 'jpeg', quality: 94 }); };
  if (stills) { for (const t of stills.split(',')) writeFileSync(`${out}/${lang}-${t}.jpg`, await shot(Number(t))); return; }
  const length = await page.evaluate('LENGTH');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-vf', 'scale=720:1280:flags=lanczos:in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', `${out}/kiddu-${lang}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < length * FPS; i++) if (!ff.stdin.write(await shot(i / FPS))) await new Promise((d) => ff.stdin.once('drain', d));
  ff.stdin.end(); await new Promise((d) => ff.on('close', d));
}));
await browser.close(); server.close();
