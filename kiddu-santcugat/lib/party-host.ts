import 'server-only';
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
