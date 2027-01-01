import 'server-only';
/** What this phone may do with a party, from its cookies (nothing is stored about the visitor). */
import { cookies } from 'next/headers';
import { isAdmin } from './admin';
import { hostKeyMatches } from './party';
import type { Party } from './party-logic';

export { claimedChild } from './contexts/party/domain/guest-proof';
export { answeredLast, guestProof as guestCookieValue } from './party';

/** The host's phone keeps the private key in this cookie (set when the party is made or the host link is opened). */
export const hostCookie = (id: string) => `kiddu_host_${id}`;
/** A family's phone keeps the proof of its latest answer in this one (contexts/party/domain/guest-proof.ts). Families still see "the time changed" with an old cookie. */
export const guestCookie = (partyId: string) => `kiddu_party_${partyId}`;

export async function isPartyHost(p: Party): Promise<boolean> {
  return hostKeyMatches(p, (await cookies()).get(hostCookie(p.id))?.value);
}

/** The host (by key) or a Kiddu editor may manage a party. */
export async function canManage(p: Party): Promise<boolean> {
  return (await isPartyHost(p)) || (await isAdmin());
}

/** Party ids this phone hosts or answered. */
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
