import 'server-only';
import { cleanImage } from './image-clean';
import { siteConfig } from './config';

/** An uploaded invitation picture, checked (real type, size) and cleaned of location/camera data. */
export async function readImage(file: File): Promise<{ ok: true; bytes: Uint8Array; type: string } | { ok: false; error: 'image' | 'imagesize' }> {
  const maxKb = Number(siteConfig().parties?.max_image_kb ?? 3000);
  if (file.size > maxKb * 1024) return { ok: false, error: 'imagesize' };
  const clean = cleanImage(new Uint8Array(await file.arrayBuffer()));
  return clean ? { ok: true, bytes: clean.bytes, type: clean.type } : { ok: false, error: 'image' };
}
