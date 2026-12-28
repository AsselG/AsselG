import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { isAdmin } from './admin';
import { hostKeyMatches } from './party';
import type { Guest, Party } from './party-logic';
import { store } from './store';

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

// "This phone gave the latest answer for child X": the cookie is `<guestId>.<signature>`. A guest id alone is public
// (it is in the invitation's child list). The signature also covers when that child was last answered for, so it
// stops counting as soon as another phone answers. Families still see "the time changed" with an old cookie.
export const guestCookie = (partyId: string) => `kiddu_party_${partyId}`;

// The signing secret is random and made by the site itself: never the admin key, which guests could then guess at.
const SECRET_KEY = 'secret:guest';
let secret: string | null = null;
async function guestSecret(create: boolean): Promise<string | null> {
  secret ??= await store().get<string>(SECRET_KEY);
  if (!secret && create) secret = await store().update<string>(SECRET_KEY, (s) => s ?? randomBytes(32).toString('base64url'));
  return secret;
}
const sign = (key: string, partyId: string, g: Pick<Guest, 'id' | 'answeredMs'>) => createHmac('sha256', key).update(`kiddu-guest-v2:${partyId}:${g.id}:${g.answeredMs ?? 0}`).digest();

export async function guestCookieValue(partyId: string, g: Pick<Guest, 'id' | 'answeredMs'>): Promise<string> {
  return `${g.id}.${sign((await guestSecret(true))!, partyId, g).toString('base64url')}`;
}
/** Tells for any child of this party whether the phone with this cookie gave the latest answer. */
export async function answeredLast(partyId: string, value: string | undefined): Promise<(g: Pick<Guest, 'id' | 'answeredMs'>) => boolean> {
  const m = /^([\w-]{1,40})\.([\w-]{43})$/.exec(value ?? '');
  const key = m && (await guestSecret(false));
  if (!m || !key) return () => false;
  const got = Buffer.from(m[2], 'base64url');
  return (g) => {
    const want = sign(key, partyId, g);
    return g.id === m[1] && !!g.answeredMs && got.length === want.length && timingSafeEqual(got, want);
  };
}
