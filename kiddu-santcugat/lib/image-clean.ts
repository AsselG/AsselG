/**
 * Invitation pictures: check the real type from the bytes and remove metadata (EXIF, GPS, camera,
 * XMP, text chunks) before anyone can download the picture. Pure byte handling, no image library.
 */
export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

export function sniff(b: Uint8Array): ImageType | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  return null;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/** JPEG blocks needed to draw the picture; everything else (EXIF, GPS, XMP, MPF, C2PA, comments...) goes. */
const isFrameOrTable = (m: number) => (m >= 0xc0 && m <= 0xcf && m !== 0xc8) || m === 0xdb || m === 0xdd;
const startsWith = (b: Uint8Array, at: number, s: string) => ascii(b, at, s.length) === s;
function keepJpegBlock(b: Uint8Array, at: number, marker: number): boolean {
  if (isFrameOrTable(marker)) return true;
  if (marker === 0xe0) return startsWith(b, at + 4, 'JFIF\0');          // APP0 JFIF (no thumbnail risk worth keeping JFXX)
  if (marker === 0xe2) return startsWith(b, at + 4, 'ICC_PROFILE\0');   // APP2 colour profile only, not MPF
  if (marker === 0xee) return startsWith(b, at + 4, 'Adobe');           // APP14 colour transform
  return false;
}

/**
 * JPEG: keep only the blocks above, walk the compressed data, and stop at the end marker so a second
 * picture or anything appended after it (motion photos, depth maps with their own EXIF) is dropped.
 */
function cleanJpeg(b: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 2 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; } // fill byte
    if (marker === 0xd9) { parts.push(b.subarray(i, i + 2)); return concat(parts); }
    if (i + 4 > b.length) return null;
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return null;
    if (marker === 0xda) {
      // Start of scan: header, then compressed data until the next real marker (FF00 and restart markers are data).
      let j = i + 2 + len;
      while (j + 1 < b.length && !(b[j] === 0xff && b[j + 1] !== 0x00 && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) j++;
      if (j + 1 >= b.length) return null;
      parts.push(b.subarray(i, j));
      i = j;
      continue;
    }
    if (keepJpegBlock(b, i, marker)) parts.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return null;
}

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'pHYs', 'bKGD', 'acTL', 'fcTL', 'fdAT']);
/** PNG: keep only the chunks needed to draw it (drops eXIf, tEXt, iTXt, zTXt, tIME). */
function cleanPng(b: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + len;
    if (end > b.length) return null;
    if (PNG_KEEP.has(type)) parts.push(b.subarray(i, end));
    i = end;
    if (type === 'IEND') return concat(parts);
  }
  return null;
}

const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
/** WebP: keep only the chunks needed to draw it (drops EXIF, XMP, anything unknown and anything after the end). */
function cleanWebp(b: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [];
  let i = 12;
  const stop = Math.min(b.length, 8 + (b[4] | (b[5] << 8) | (b[6] << 16)) + b[7] * 2 ** 24); // the size written in the file
  while (i + 8 <= stop) {
    const type = ascii(b, i, 4);
    const len = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24);
    const end = i + 8 + len + (len % 2);
    if (len < 0 || end > b.length + 1) return null;
    if (WEBP_KEEP.has(type)) {
      const chunk = b.slice(i, Math.min(end, b.length));
      if (type === 'VP8X' && chunk.length > 8) chunk[8] &= ~(0x04 | 0x08); // XMP and EXIF flags
      parts.push(chunk);
    }
    i = end;
  }
  const body = concat(parts);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  const size = body.length + 4;
  head[4] = size & 0xff; head[5] = (size >> 8) & 0xff; head[6] = (size >> 16) & 0xff; head[7] = (size >>> 24) & 0xff;
  return concat([head, body]);
}

/** The cleaned picture and its real type, or null when it is not a JPEG, PNG or WebP we can read. */
export function cleanImage(b: Uint8Array): { bytes: Uint8Array; type: ImageType } | null {
  const type = sniff(b);
  if (!type) return null;
  const bytes = type === 'image/jpeg' ? cleanJpeg(b) : type === 'image/png' ? cleanPng(b) : cleanWebp(b);
  return bytes ? { bytes, type } : null;
}
