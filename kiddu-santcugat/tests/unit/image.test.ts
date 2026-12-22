import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { cleanImage, sniff } from '../../lib/image-clean';

const read = (f: string) => new Uint8Array(fs.readFileSync(`tests/fixtures/images/${f}`));
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s));

describe('invitation pictures are checked and cleaned', () => {
  it('knows the real type from the bytes, not the file name', () => {
    expect(sniff(read('invitation.png'))).toBe('image/png');
    expect(sniff(read('photo-with-gps.jpg'))).toBe('image/jpeg');
    expect(sniff(read('photo-with-exif.webp'))).toBe('image/webp');
    expect(cleanImage(read('notes.txt'))).toBeNull();
  });
  for (const f of ['photo-with-gps.jpg', 'photo-with-exif.png', 'photo-with-exif.webp']) {
    it(`removes camera and location data from ${f}`, () => {
      const before = read(f);
      expect(has(before, 'TestCam'), 'the fixture carries metadata').toBe(true);
      const out = cleanImage(before)!;
      expect(out).not.toBeNull();
      expect(has(out.bytes, 'TestCam')).toBe(false);
      expect(has(out.bytes, 'Exif')).toBe(false);
      expect(out.bytes.length).toBeLessThan(before.length);
      expect(sniff(out.bytes)).toBe(out.type);
    });
  }
  it('keeps a clean picture intact', () => {
    const png = read('invitation.png');
    expect(Buffer.from(cleanImage(png)!.bytes).equals(Buffer.from(png))).toBe(true);
  });
  it('refuses a broken picture', () => {
    expect(cleanImage(read('photo-with-gps.jpg').subarray(0, 40))).toBeNull();
  });
});

describe('phone photos with hidden extra pictures', () => {
  const seg = (marker: number, body: string) => {
    const data = Buffer.from(body, 'latin1');
    return Buffer.concat([Buffer.from([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 0xff]), data]);
  };
  const clean = Buffer.from(cleanImage(read('photo-with-gps.jpg'))!.bytes);
  // A second picture (motion photo / depth map) after the end, carrying its own EXIF and GPS.
  const secondPicture = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe1, 'Exif\0\0TestCam GPS 41.47N'), Buffer.from([0xff, 0xd9])]);
  const withExtras = Buffer.concat([
    clean.subarray(0, 2),
    seg(0xe2, 'MPF\0TestCam'),            // multi-picture index in APP2
    seg(0xeb, 'JN TestCam c2pa'),          // APP11 (JUMBF / C2PA)
    seg(0xe2, 'ICC_PROFILE\0keep-me'),     // colour profile: needed to draw it
    clean.subarray(2),
    secondPicture,
  ]);

  it('drops everything after the picture ends and every block it does not need', () => {
    const out = cleanImage(new Uint8Array(withExtras))!;
    expect(out).not.toBeNull();
    expect(has(out.bytes, 'TestCam')).toBe(false);
    expect(has(out.bytes, 'GPS')).toBe(false);
    expect(has(out.bytes, 'MPF')).toBe(false);
    expect(has(out.bytes, 'keep-me')).toBe(true);
    const b = Buffer.from(out.bytes);
    expect(b.subarray(-2).equals(Buffer.from([0xff, 0xd9])), 'ends with the end marker').toBe(true);
    expect(b.indexOf(Buffer.from([0xff, 0xd8]), 2), 'no second picture').toBe(-1);
  });
  it('a clean picture comes out the same', () => {
    expect(Buffer.from(cleanImage(new Uint8Array(clean))!.bytes).equals(clean)).toBe(true);
  });
});

it('keeps every scan of a progressive picture with restart markers', () => {
  const before = read('progressive.jpg');
  expect(has(before, 'TestCam'), 'the fixture carries a comment').toBe(true);
  const b = Buffer.from(cleanImage(before)!.bytes);
  expect(has(b, 'TestCam')).toBe(false);
  const scans = (x: Uint8Array) => { let n = 0; for (let i = 0; i + 1 < x.length; i++) if (x[i] === 0xff && x[i + 1] === 0xda) n++; return n; };
  expect(scans(b)).toBe(scans(before));
  expect(scans(b)).toBeGreaterThan(1);
  expect(before.length - b.length).toBe(4 + 'TestCam'.length); // only the comment block went
});

it('WebP: keeps only the blocks needed to draw it, and nothing after its end', () => {
  const chunk = (type: string, body: string) => {
    const d = Buffer.from(body.length % 2 ? `${body}\0` : body, 'latin1'), h = Buffer.alloc(8);
    h.write(type, 0, 'latin1'); h.writeUInt32LE(body.length, 4);
    return Buffer.concat([h, d]);
  };
  const clean = Buffer.from(cleanImage(read('photo-with-exif.webp'))!.bytes);
  const inside = Buffer.concat([clean, chunk('GPSx', 'TestCam 41.47N')]);
  inside.writeUInt32LE(inside.length - 8, 4);
  const out = cleanImage(new Uint8Array(Buffer.concat([inside, chunk('ALPH', 'TestCam after the end')])))!;
  expect(Buffer.from(out.bytes).equals(clean)).toBe(true);
});
