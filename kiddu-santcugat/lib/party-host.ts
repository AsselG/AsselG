import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { isAdmin } from './admin';
import { hostKeyMatches } from './party';
import type { Party } from './party-logic';

/** The host's phone keeps the private key in this cookie (set when the party is made or the host link is opened). */
export const hostCookie = (id: string) => `kiddu_host_${id}`;

export async function isPartyHost(p: Party): Promise<boolean> {
  return hostKeyMatches(p, (await cookies()).get(hostCookie(p.id))?.value);
}

/** The host (by key) or a Kiddu editor may manage a party. */
export async function canManage(p: Party): Promise<boolean> {
  return (await isPartyHost(p)) || (await isAdmin());
}

/** Party ids this phone hosts or answered, from its cookies (nothing is stored about the visitor). */
export async function myPartyIds(): Promise<{ id: string; role: 'host' | 'guest' }[]> {
  const out = new Map<string, 'host' | 'guest'>();
  for (const c of (await cookies()).getAll()) {
    const h = /^kiddu_host_([\w-]{8,40})$/.exec(c.name);
    if (h) { out.set(h[1], 'host'); continue; }
    const g = /^kiddu_party_([\w-]{8,40})$/.exec(c.name);
    if (g && !out.has(g[1])) out.set(g[1], 'guest');
  }
  return [...out].map(([id, role]) => ({ id, role }));
}

// "This phone answered for child X": the cookie is `<guestId>.<signature>`. A guest id alone is public
// (it is in the invitation's child list), so without the signature anyone could pose as another family
// and read its private note. Secret: KIDDU_GUEST_SECRET, else the admin key; with neither, no pre-fill.
export const guestCookie = (partyId: string) => `kiddu_party_${partyId}`;
const guestSecret = () => process.env.KIDDU_GUEST_SECRET || process.env.KIDDU_ADMIN_KEY || '';
const sign = (secret: string, partyId: string, guestId: string) => createHmac('sha256', secret).update(`kiddu-guest-v1:${partyId}:${guestId}`).digest('base64url');

export function guestCookieValue(partyId: string, guestId: string): string {
  const secret = guestSecret();
  return secret ? `${guestId}.${sign(secret, partyId, guestId)}` : guestId;
}
/** The guest this phone answered for, only when the cookie carries a valid signature. */
export function guestFromCookie(partyId: string, value: string | undefined): string | null {
  const secret = guestSecret();
  const m = /^([\w-]{1,40})\.([\w-]{43})$/.exec(value ?? '');
  if (!secret || !m) return null;
  const want = Buffer.from(sign(secret, partyId, m[1])), got = Buffer.from(m[2]);
  return want.length === got.length && timingSafeEqual(want, got) ? m[1] : null;
}
