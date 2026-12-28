// Decodes the original fixtures and every cleaned probe output in Chromium and compares pixels.
// Run after jpeg.probe.ts: node docs/reviews/probes/decode-in-browser.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const dir = 'docs/reviews/probes/out';
const files = { 'orig-photo-with-gps.jpg': fs.readFileSync('tests/fixtures/images/photo-with-gps.jpg'), 'orig-progressive.jpg': fs.readFileSync('tests/fixtures/images/progressive.jpg') };
for (const f of fs.readdirSync(dir)) if (f.endsWith('.jpg')) files[f] = fs.readFileSync(`${dir}/${f}`);
const browser = await chromium.launch();
const page = await browser.newPage();
const res = {};
for (const [name, buf] of Object.entries(files)) {
  res[name] = await page.evaluate(async (b64) => {
    try {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      const c = new OffscreenCanvas(bmp.width, bmp.height); const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
      const d = x.getImageData(0, 0, bmp.width, bmp.height).data; let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d[i]) >>> 0;
      return `${bmp.width}x${bmp.height} pixelhash=${h}`;
    } catch (e) { return `DECODE FAILED: ${e}`; }
  }, buf.toString('base64'));
  console.log(`[decode] ${name}: ${res[name]}`);
}
await browser.close();
