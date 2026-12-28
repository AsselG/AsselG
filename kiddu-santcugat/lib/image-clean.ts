/**
 * Invitation pictures: check the real type from the bytes and remove metadata (EXIF, GPS, camera,
 * XMP, text chunks) before anyone can download the picture. Pure byte handling, no image library.
 */
import { inflateSync } from 'node:zlib';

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

const startsWith = (b: Uint8Array, at: number, s: string) => ascii(b, at, s.length) === s;
/** A colour profile that names the device it was made for (many contain the phone or camera model). */
const namesDevice = (profile: Uint8Array) => ['dmdd', 'dmnd'].some((tag) => Buffer.from(profile).includes(tag));

/** The rotation note of a photo (1-8) from its EXIF block; 1 (upright) when there is none. */
function rotation(tiff: Uint8Array): number {
  const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  try {
    const le = v.getUint16(0) === 0x4949, ifd = v.getUint32(4, le);
    for (let i = 0; i < v.getUint16(ifd, le); i++) {
      const at = ifd + 2 + i * 12;
      if (v.getUint16(at, le) === 0x0112) { const o = v.getUint16(at + 8, le); return o >= 1 && o <= 8 ? o : 1; }
    }
  } catch { /* broken EXIF: treat as upright */ }
  return 1;
}
/** A new EXIF block holding the rotation and nothing else. */
const rotationBlock = (o: number) => Uint8Array.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]);

/**
 * JPEG: keep only what is needed to draw it (frame and table blocks, picture data) and stop at the end marker, so a
 * second picture or a video after it is dropped. The few extra blocks browsers use are cut to their fixed
 * length (JFIF, Adobe), checked (colour profile) or written new (rotation): a block's name says nothing about its content.
 */
function cleanJpeg(b: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [], icc: Uint8Array[] = [];
  let jfif: Uint8Array | null = null, adobe: Uint8Array | null = null, turned = 1, scans = 0, i = 2;
  const END = Uint8Array.from([0xff, 0xd9]);
  const done = () => {
    const profile = icc.length && !namesDevice(concat(icc.map((s) => s.subarray(18)))) ? icc : [];
    return concat([b.subarray(0, 2), ...(jfif ? [jfif] : []), ...(turned > 1 ? [rotationBlock(turned)] : []), ...profile, ...(adobe ? [adobe] : []), ...parts, END]);
  };
  while (i + 2 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; } // fill byte
    if (m === 0xd9) return done();
    if (i + 4 > b.length) break;
    const len = (b[i + 2] << 8) | b[i + 3], next = i + 2 + len;
    if (len < 2 || next > b.length) return null;
    if (m === 0xda) {
      // Start of scan: header, then compressed data until the next real marker (FF00 and restart markers are data).
      let j = next;
      while (j + 1 < b.length && !(b[j] === 0xff && b[j + 1] !== 0x00 && !(b[j + 1] >= 0xd0 && b[j + 1] <= 0xd7))) j++;
      scans++;
      if (j + 1 >= b.length) { parts.push(b.subarray(i, b[b.length - 1] === 0xff ? b.length - 1 : b.length)); return done(); } // the end marker is missing: add it
      parts.push(b.subarray(i, j));
      i = j;
      continue;
    }
    if ((m >= 0xc0 && m <= 0xcf && m !== 0xc8) || m === 0xdb || m === 0xdd) parts.push(b.subarray(i, next));
    else if (m === 0xe0 && len >= 16 && startsWith(b, i + 4, 'JFIF\0')) { jfif = b.slice(i, i + 18); jfif[2] = 0; jfif[3] = 16; jfif[16] = jfif[17] = 0; } // without its small preview
    else if (m === 0xee && len >= 14 && startsWith(b, i + 4, 'Adobe')) { adobe = b.slice(i, i + 16); adobe[2] = 0; adobe[3] = 14; }
    else if (m === 0xe2 && len >= 16 && startsWith(b, i + 4, 'ICC_PROFILE\0')) icc.push(b.subarray(i, next));
    else if (m === 0xe1 && startsWith(b, i + 4, 'Exif\0\0')) turned = rotation(b.subarray(i + 10, next));
    i = next;
  }
  return scans ? done() : null;
}

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'sBIT', 'pHYs', 'bKGD', 'acTL', 'fcTL', 'fdAT']);
/** iCCP: a name, a zero, the method (0), then the compressed profile. Unreadable counts as naming a device. */
function pngProfileNamesDevice(d: Uint8Array): boolean {
  try { return namesDevice(inflateSync(d.subarray(d.indexOf(0) + 2), { maxOutputLength: 4_000_000 })); } catch { return true; }
}
/** PNG: keep only the chunks needed to draw it (drops eXIf, tEXt, iTXt, zTXt, tIME). */
function cleanPng(b: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + len;
    if (end > b.length) return null;
    if (PNG_KEEP.has(type) && !(type === 'iCCP' && pngProfileNamesDevice(b.subarray(i + 8, end - 4)))) parts.push(b.subarray(i, end));
    i = end;
    if (type === 'IEND') return concat(parts);
  }
  return null;
}

const WEBP_KEEP = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ANIM', 'ANMF', 'ICCP']);
const FRAME_KEEP = new Set(['ALPH', 'VP8 ', 'VP8L']);
const PICTURE = new Set(['VP8 ', 'VP8L', 'ANMF']);
const size32 = (n: number) => Uint8Array.from([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff]);

/** The blocks of b from `at` to `stop`, only the kinds in `keep`. Null when a block runs past the end. */
function webpBlocks(b: Uint8Array, at: number, stop: number, keep: Set<string>): { type: string; bytes: Uint8Array }[] | null {
  const out: { type: string; bytes: Uint8Array }[] = [];
  for (let i = at; i + 8 <= stop;) {
    const type = ascii(b, i, 4);
    const len = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24);
    const end = i + 8 + len + (len % 2);
    if (len < 0 || end > b.length + 1) return null;
    if (keep.has(type)) out.push({ type, bytes: b.slice(i, Math.min(end, b.length)) });
    i = end;
  }
  return out;
}

/** WebP: keep only the blocks needed to draw it, also inside animation frames (drops EXIF, XMP, unknown blocks and anything after the end). */
function cleanWebp(b: Uint8Array): Uint8Array | null {
  const stop = Math.min(b.length, 8 + (b[4] | (b[5] << 8) | (b[6] << 16)) + b[7] * 2 ** 24); // the size written in the file
  let blocks = webpBlocks(b, 12, stop, WEBP_KEEP);
  if (!blocks?.some((x) => PICTURE.has(x.type))) return null; // nothing to draw
  if (blocks.some((x) => x.type === 'ICCP' && namesDevice(x.bytes))) blocks = blocks.filter((x) => x.type !== 'ICCP');
  const profile = blocks.some((x) => x.type === 'ICCP');
  const parts: Uint8Array[] = [];
  for (const { type, bytes } of blocks) {
    if (type === 'VP8X' && bytes.length > 8) bytes[8] &= ~(0x04 | 0x08 | (profile ? 0 : 0x20)); // no XMP, no EXIF, profile only if kept
    if (type !== 'ANMF') { parts.push(bytes); continue; }
    const inner = webpBlocks(bytes, 24, bytes.length, FRAME_KEEP); // 8 bytes block header + 16 bytes frame position and timing
    if (!inner?.length) return null;
    const body = concat([bytes.subarray(8, 24), ...inner.map((x) => x.bytes)]);
    parts.push(bytes.subarray(0, 4), size32(body.length), body);
  }
  const body = concat(parts);
  return concat([b.subarray(0, 4), size32(body.length + 4), b.subarray(8, 12), body]);
}

/** The cleaned picture and its real type, or null when it is not a JPEG, PNG or WebP we can read. */
export function cleanImage(b: Uint8Array): { bytes: Uint8Array; type: ImageType } | null {
  const type = sniff(b);
  if (!type) return null;
  const bytes = type === 'image/jpeg' ? cleanJpeg(b) : type === 'image/png' ? cleanPng(b) : cleanWebp(b);
  return bytes ? { bytes, type } : null;
}
