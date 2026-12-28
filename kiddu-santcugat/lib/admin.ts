import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

export const ADMIN_COOKIE = 'kiddu_admin';
const sign = (key: string) => createHmac('sha256', key).update('kiddu-admin-v1').digest('hex');

export function adminCookieFor(key: string): string | null {
  const admin = process.env.KIDDU_ADMIN_KEY;
  // Compare hashes: any input is fine (accents too) and nothing tells how long the key is.
  const hash = (s: string) => createHash('sha256').update(s).digest();
  if (!admin || !timingSafeEqual(hash(key), hash(admin))) return null;
  return sign(admin);
}

export async function isAdmin(): Promise<boolean> {
  const admin = process.env.KIDDU_ADMIN_KEY;
  const c = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!admin || !c) return false;
  const want = sign(admin);
  return c.length === want.length && timingSafeEqual(Buffer.from(c), Buffer.from(want));
}

/** Admin pages do not exist for anyone else. */
export async function requireAdmin() { if (!(await isAdmin())) notFound(); }
