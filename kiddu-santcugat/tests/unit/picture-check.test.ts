import fs from 'node:fs';
import { expect, it } from 'vitest';
import { cleanImage } from '../../lib/image-clean';
// @ts-expect-error plain JavaScript used by scripts/smoke-party.mjs
import { hiddenIn } from '../../scripts/picture-check.mjs';

it('the smoke check sees hidden data in a picture, and none in a cleaned one', () => {
  const photo = fs.readFileSync('tests/fixtures/images/photo-with-gps.jpg');
  const clean = Buffer.from(cleanImage(new Uint8Array(photo))!.bytes);
  expect(hiddenIn(photo)).toContain('EXIF (camera, maybe location)');
  expect(hiddenIn(Buffer.concat([clean, clean]))).toEqual(['second picture']);
  expect(hiddenIn(fs.readFileSync('tests/fixtures/images/sideways-restarts.jpg'))).toContain('EXIF (camera, maybe location)');
  for (const mark of ['ftypisom', 'ftypqt', 'Photoshop 3.0\0']) expect(hiddenIn(Buffer.concat([clean, Buffer.from(mark, 'latin1')])), mark).toHaveLength(1);
  for (const f of ['photo-with-gps.jpg', 'progressive.jpg', 'photo-with-exif.png', 'photo-with-exif.webp', 'invitation.png', 'sideways-restarts.jpg', 'animated.webp']) {
    expect(hiddenIn(cleanImage(new Uint8Array(fs.readFileSync(`tests/fixtures/images/${f}`)))!.bytes), f).toEqual([]);
  }
});
