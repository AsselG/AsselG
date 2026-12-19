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
