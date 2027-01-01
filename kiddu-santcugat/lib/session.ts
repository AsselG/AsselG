import 'server-only';
import { cookies, headers } from 'next/headers';
import { profileFromForm } from './profile-form';
import { createProfile, groupById, PROFILE_COOKIE, profileById, profileFromCookie } from './social';
import type { Group, Profile } from './social-logic';

/** The family on this phone, from the profile cookie. */
export async function currentProfile(): Promise<Profile | null> {
  return profileFromCookie((await cookies()).get(PROFILE_COOKIE)?.value, profileById);
}

/** The family on this phone; without one, a first name makes it. null: the name is missing. */
export async function profileOrNew(form: { get: (k: string) => string; all: (k: string) => string[] }, now: string): Promise<{ family: Profile; created: boolean } | null> {
  const me = await currentProfile();
  if (me) return { family: me, created: false };
  const input = profileFromForm(form);
  return input && { family: await createProfile({ ...input, interests: [], languages: [] }, now), created: true };
}

/** The signed-in family if it belongs to the group. */
export async function memberOf(group: Group | null): Promise<Profile | null> {
  if (!group) return null;
  const p = await currentProfile();
  return p && group.members.some((m) => m.id === p.id) ? p : null;
}

export async function organiserToken(planId: string, query?: string): Promise<string | undefined> {
  return query ?? (await cookies()).get(`kiddu_o_${planId}`)?.value;
}

export async function origin(): Promise<string> {
  const h = await headers();
  const proto = h.get('x-forwarded-proto') ?? 'http';
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost';
  return `${proto}://${host}`;
}

export { groupById };
