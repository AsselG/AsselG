import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Guest } from './party';

/**
 * "This phone gave the latest answer for child X", as `<guestId>.<signature>`. A guest id alone is public (it is in the invitation's
 * child list). The signature also covers when that child was last answered for, so it stops counting as soon as another phone answers.
 */
export type Answered = Pick<Guest, 'id' | 'answeredMs'>;

const sign = (secret: string, partyId: string, g: Answered) => createHmac('sha256', secret).update(`kiddu-guest-v2:${partyId}:${g.id}:${g.answeredMs ?? 0}`).digest();

export const proofFor = (secret: string, partyId: string, g: Answered) => `${g.id}.${sign(secret, partyId, g).toString('base64url')}`;

/** The two parts of a proof; null when it is not one. */
export function readProof(value: string | undefined): { guestId: string; signature: string } | null {
  const m = /^([\w-]{1,40})\.([\w-]{43})$/.exec(value ?? '');
  return m && { guestId: m[1], signature: m[2] };
}
export function provedBy(secret: string, partyId: string, proof: { guestId: string; signature: string }, g: Answered): boolean {
  const got = Buffer.from(proof.signature, 'base64url'), want = sign(secret, partyId, g);
  return g.id === proof.guestId && !!g.answeredMs && got.length === want.length && timingSafeEqual(got, want);
}
/** The child a cookie names, also in cookies from before signing. Not proved: only for things that are not private. */
export const claimedChild = (value: string | undefined) => value?.split('.')[0];
