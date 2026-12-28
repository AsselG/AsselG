// Restart-marker JPEGs made by make-restart-jpegs.py: cleaned, then decoded by decode-in-browser.mjs.
import { expect, it } from 'vitest';
import fs from 'node:fs';
import { cleanImage } from '../../../lib/image-clean';
const dir = 'docs/reviews/probes/out';
for (const f of ['rst-baseline.jpg', 'rst-progressive.jpg']) {
  it(`cleans ${f}`, () => {
    if (!fs.existsSync(`${dir}/${f}`)) return console.log(`[rst-probe] run make-restart-jpegs.py first`);
    const before = fs.readFileSync(`${dir}/${f}`);
    const r = cleanImage(new Uint8Array(before));
    expect(r).not.toBeNull();
    const b = Buffer.from(r!.bytes);
    console.log(`[rst-probe] ${f}: ${before.length} -> ${b.length} bytes; GPS-LEAK-CAM survives=${b.includes('GPS-LEAK-CAM')}; Exif survives=${b.includes('Exif')}`);
    expect(b.includes('GPS-LEAK-CAM')).toBe(false);
    fs.writeFileSync(`${dir}/clean-${f}`, b);
  });
}
