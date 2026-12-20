import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The cookie that remembers which child this phone answered for on a party.
 * Guest ids are public (they are the options of the child list), so the cookie carries a
 * signature only the server can make: `<guestId>.<hmac>`. Only a phone that really answered
 * for a child gets that child's answer (private note included) filled back into the form.
 * Nothing new is stored: the signature is derived from KIDDU_ADMIN_KEY. Without that key
 * nothing is ever filled back (safe default). Changing the key only forgets the pre-fill.
 */
export const guestCookie = (partyId: string) => `kiddu_party_${partyId}`;

const secret = () => process.env.KIDDU_ADMIN_KEY || '';
const sign = (key: string, partyId: string, guestId: string) =>
  createHmac('sha256', key).update(`kiddu-party-guest-v1:${partyId}:${guestId}`).digest('base64url');

/** Cookie value for a phone that just answered for `guestId`. */
export function guestCookieValue(partyId: string, guestId: string): string {
  const key = secret();
  return key ? `${guestId}.${sign(key, partyId, guestId)}` : guestId;
}

/** The guest this phone really answered for, or undefined when the cookie is missing, old or forged. */
export function verifiedGuestId(partyId: string, value: string | undefined): string | undefined {
  const key = secret();
  if (!key || !value) return undefined;
  const dot = value.lastIndexOf('.');
  if (dot < 1) return undefined;
  const guestId = value.slice(0, dot), got = Buffer.from(value.slice(dot + 1)), want = Buffer.from(sign(key, partyId, guestId));
  return got.length === want.length && timingSafeEqual(got, want) ? guestId : undefined;
}

/** The guest id the cookie names, signed or not. Only for things that are not private (which child to pre-select). */
export const claimedGuestId = (value: string | undefined) => (value ? value.split('.')[0] : undefined);
