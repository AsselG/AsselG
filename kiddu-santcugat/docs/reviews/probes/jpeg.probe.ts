// JPEG cleaner probes (lib/image-clean.ts). Each case prints what survives.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { cleanImage } from '../../../lib/image-clean';

const read = (f: string) => fs.readFileSync(`tests/fixtures/images/${f}`);
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s, 'latin1'));
const seg = (marker: number, body: string | Buffer) => {
  const data = typeof body === 'string' ? Buffer.from(body, 'latin1') : body;
  return Buffer.concat([Buffer.from([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 0xff]), data]);
};
const base = Buffer.from(cleanImage(new Uint8Array(read('photo-with-gps.jpg')))!.bytes);
const sos = base.indexOf(Buffer.from([0xff, 0xda]));
const head = base.subarray(0, sos), scan = base.subarray(sos, base.length - 2);
const EOI = Buffer.from([0xff, 0xd9]);
const run = (b: Buffer) => { const o = cleanImage(new Uint8Array(b)); return o ? Buffer.from(o.bytes) : null; };
const out: Record<string, string> = {};
export const CASES: Record<string, Buffer> = {};

describe('JPEG cleaner probes', () => {
  const cases: [string, Buffer, string[]][] = [
    ['exif-after-scan (APP1 between scan and EOI)', Buffer.concat([head, scan, seg(0xe1, 'Exif\0\0GPS-LEAK'), EOI]), ['GPS-LEAK']],
    ['comment-after-scan', Buffer.concat([head, scan, seg(0xfe, 'GPS-LEAK'), EOI]), ['GPS-LEAK']],
    ['trailing data after EOI', Buffer.concat([base, Buffer.from('GPS-LEAK trailer')]), ['GPS-LEAK']],
    ['second SOI+EXIF after EOI', Buffer.concat([base, Buffer.from([0xff, 0xd8]), seg(0xe1, 'Exif\0\0GPS-LEAK'), EOI]), ['GPS-LEAK']],
    ['fill bytes before markers', Buffer.concat([base.subarray(0, 2), Buffer.from([0xff, 0xff, 0xff]), head.subarray(2), scan, Buffer.from([0xff, 0xff]), EOI]), []],
    ['APP2 MPF', Buffer.concat([head.subarray(0, 2), seg(0xe2, 'MPF\0GPS-LEAK'), head.subarray(2), scan, EOI]), ['GPS-LEAK']],
    ['APP0 JFXX thumbnail', Buffer.concat([head.subarray(0, 2), seg(0xe0, 'JFXX\0GPS-LEAK'), head.subarray(2), scan, EOI]), ['GPS-LEAK']],
    ['APP0 JFIF with trailing bytes (kept: allowlist checks only the first 5 bytes)', Buffer.concat([head.subarray(0, 2), seg(0xe0, 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0GPS-LEAK'), head.subarray(2), scan, EOI]), []],
    ['APP2 ICC_PROFILE carrying text (kept by design)', Buffer.concat([head.subarray(0, 2), seg(0xe2, 'ICC_PROFILE\0\x01\x01 dmdd iPhone 15 Pro'), head.subarray(2), scan, EOI]), []],
    ['APP14 Adobe carrying text (kept by design)', Buffer.concat([head.subarray(0, 2), seg(0xee, 'Adobe\0GPS-LEAK'), head.subarray(2), scan, EOI]), []],
    ['APP13 IPTC', Buffer.concat([head.subarray(0, 2), seg(0xed, 'Photoshop 3.0\0GPS-LEAK'), head.subarray(2), scan, EOI]), ['GPS-LEAK']],
    ['APP11 C2PA', Buffer.concat([head.subarray(0, 2), seg(0xeb, 'JP GPS-LEAK'), head.subarray(2), scan, EOI]), ['GPS-LEAK']],
    ['no EOI (truncated phone file)', Buffer.concat([head, scan]), []],
  ];
  for (const [name, b, mustNotSurvive] of cases) {
    it(name, () => {
      CASES[name] = b;
      const r = run(b);
      out[name] = r === null ? 'REJECTED' : `${r.length} bytes; GPS-LEAK survives=${has(r, 'GPS-LEAK')}; iPhone survives=${has(r, 'iPhone')}; ends FFD9=${r.subarray(-2).equals(EOI)}`;
      console.log(`[jpeg-probe] ${name}: ${out[name]}`);
      if (r) for (const s of mustNotSurvive) expect(has(r, s), `${s} survives`).toBe(false);
    });
  }
  it('writes cleaned outputs for the browser decode check', () => {
    fs.mkdirSync('docs/reviews/probes/out', { recursive: true });
    for (const f of ['photo-with-gps.jpg', 'progressive.jpg']) {
      const r = run(read(f));
      expect(r).not.toBeNull();
      fs.writeFileSync(`docs/reviews/probes/out/clean-${f}`, r!);
    }
    for (const [name, b] of Object.entries(CASES)) {
      const r = run(b);
      if (r) fs.writeFileSync(`docs/reviews/probes/out/case-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.jpg`, r);
    }
  });
});
