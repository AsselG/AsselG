import 'server-only';
/** The community context, connected to the real store, random numbers, clock and config. The rules are in lib/contexts/community (see lib/contexts/README.md). */
import { randomBytes } from 'node:crypto';
import { siteConfig } from './config';
import { kvCommunityStore } from './contexts/community/adapters/kv';
import { classUseCases } from './contexts/community/application/classes';
import { familyUseCases } from './contexts/community/application/families';
import { planUseCases } from './contexts/community/application/plans';
import type { Profile } from './contexts/community/domain/family';
import type { CommunityPorts } from './contexts/community/ports';
import { store } from './store';

export { popularItems, type NewPlan } from './contexts/community/domain/plan';
export type { ProfileInput } from './contexts/community/domain/family';

/** Also used by lib/party.ts. */
export const newToken = (bytes = 16) => randomBytes(bytes).toString('base64url');

const ports: CommunityPorts = {
  ...kvCommunityStore(store), newToken, timestamp: () => new Date().toISOString(),
  rules: () => {
    const { profile, casals, plans } = siteConfig();
    return { maxFriends: profile.max_friends, shareCasalsByDefault: !!casals.share_with_friends_default, deletePlanAfterDays: plans.delete_days_after_plan, maxAnswersPerPlan: plans.max_rsvps_per_plan };
  },
};

export const {
  createProfile, saveProfile, profileById, profileByInvite, profileByRecovery, rotateRecovery,
  connectFamilies, disconnectFamilies, requestConnection, declineRequest, addCasal, setCasalStatus, removeCasal,
} = familyUseCases(ports);
export const { createGroup, groupById, groupByInvite, joinGroup, leaveGroup, deleteFamily } = classUseCases(ports);
export const { createPlan, getPlan, addRsvp, cancelPlan, planExists, purgePlanIfExpired, upcomingGroupPlans, plansForProfile } = planUseCases(ports);

// ---------- the family on this phone ----------
export const PROFILE_COOKIE = 'kiddu_p';
export const profileCookieValue = (p: Profile) => `${p.id}.${p.secret}`;
export function profileFromCookie(cookie: string | undefined, load: (id: string) => Promise<Profile | null>) {
  if (!cookie) return Promise.resolve(null);
  const [id, secret] = cookie.split('.');
  return load(id ?? '').then((p) => (p && p.secret === secret ? p : null));
}
