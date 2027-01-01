import { createHash, timingSafeEqual } from 'node:crypto';
import type { Party } from './party';

/** The host's private key is shown once, as a link. Only its hash is stored. */
export const hashHostKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** True when `key` is this party's private host key. */
export function hostKeyMatches(p: Pick<Party, 'hostKeyHash'>, key: string | undefined): boolean {
  if (!key || !p.hostKeyHash) return false;
  const a = Buffer.from(hashHostKey(key), 'hex'), b = Buffer.from(p.hostKeyHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
