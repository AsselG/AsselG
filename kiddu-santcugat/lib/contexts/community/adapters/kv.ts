import { createHash } from 'node:crypto';
import type { KV } from '../../../store';
import type { Group, GroupMember } from '../domain/class-group';
import type { Profile } from '../domain/family';
import type { Rsvp } from '../domain/plan';
import type { Answerer, ClassRepository, FamilyRepository, PlanDetails, PlanRepository } from '../ports';

type StoredProfile = Omit<Profile, 'friendIds' | 'requestIds'> & { friendIds?: string[]; requestIds?: string[] };
type StoredGroup = Omit<Group, 'members'>;
type StoredRsvp = Rsvp & { since: number };

/** Also for the daily deletion (lib/cleanup.ts). */
export const COMMUNITY_KEYS = { plan: 'plan:', planAnswer: 'rsvp:' } as const;
const key = {
  family: (id: string) => `profile:${id}`, familyInvite: (t: string) => `pinvite:${t}`, recovery: (t: string) => `recovery:${t}`,
  friends: (id: string) => `friend:${id}:`, friend: (id: string, other: string) => `friend:${id}:${other}`,
  requests: (to: string) => `freq:${to}:`, request: (to: string, from: string) => `freq:${to}:${from}`,
  group: (id: string) => `group:${id}`, groupInvite: (t: string) => `invite:${t}`,
  members: (gid: string) => `gmember:${gid}:`, member: (gid: string, id: string) => `gmember:${gid}:${id}`,
  plan: (id: string) => `${COMMUNITY_KEYS.plan}${id}`, answers: (planId: string) => `${COMMUNITY_KEYS.planAnswer}${planId}:`,
};
/** One answer per family profile, or per first name (any case) for answers without a profile. */
const answerKey = (planId: string, { profileId, firstName }: Answerer) =>
  `${key.answers(planId)}${profileId ? `f-${profileId}` : `n-${createHash('sha256').update(firstName.toLowerCase()).digest('hex').slice(0, 20)}`}`;

/** Answer order (organiser first): wall-clock ms, strictly increasing within this server even inside one millisecond. */
let lastSince = 0;
const nextSince = () => (lastSince = Math.max(Date.now(), lastSince + 0.001));

/** Families, classes and plans as documents in the key-value store. `kv` is asked each time: the store is chosen on first use. */
export function kvCommunityStore(kv: () => KV): { families: FamilyRepository; classes: ClassRepository; plans: PlanRepository } {
  const all = async <T>(prefix: string) => (await Promise.all((await kv().list(prefix)).map((k) => kv().get<T>(k)))).filter((x) => !!x) as T[];
  const idsUnder = async (prefix: string) => (await kv().list(prefix)).map((k) => k.slice(prefix.length));
  const removeAll = async (prefix: string) => { for (const k of await kv().list(prefix)) await kv().del(k); };
  const behind = async <T>(link: string, load: (id: string) => Promise<T | null>) => { const id = await kv().get<string>(link); return id ? load(id) : null; };

  const saveFamily = ({ friendIds: _f, requestIds: _r, ...doc }: Profile) => kv().set(key.family(doc.id), doc);
  /** Profiles saved before friends had their own documents. */
  async function splitOldProfile(id: string, doc: StoredProfile) {
    for (const f of doc.friendIds ?? []) await kv().set(key.friend(id, f), { since: doc.createdAt });
    for (const r of doc.requestIds ?? []) await kv().set(key.request(id, r), { at: doc.createdAt });
    const { friendIds: _f, requestIds: _r, ...rest } = doc;
    await kv().set(key.family(id), rest);
  }
  async function familyById(id: string): Promise<Profile | null> {
    const doc = await kv().get<StoredProfile>(key.family(id));
    if (!doc) return null;
    if (doc.friendIds?.length || doc.requestIds?.length) await splitOldProfile(id, doc);
    const [friendIds, requestIds] = await Promise.all([idsUnder(key.friends(id)), idsUnder(key.requests(id))]);
    return { ...doc, friendIds, requestIds };
  }
  async function groupById(id: string): Promise<Group | null> {
    const g = await kv().get<StoredGroup>(key.group(id));
    return g && { ...g, members: (await all<GroupMember>(key.members(id))).sort((a, b) => a.joinedAt.localeCompare(b.joinedAt)) };
  }

  return {
    families: {
      byId: familyById,
      byInvite: (t) => behind(key.familyInvite(t), familyById),
      byRecovery: (t) => behind(key.recovery(t), familyById),
      async add(p) {
        await saveFamily(p);
        await kv().set(key.familyInvite(p.inviteToken), p.id);
        await kv().set(key.recovery(p.recoveryToken), p.id);
      },
      save: saveFamily,
      async replaceRecovery(p, oldToken) {
        await kv().del(key.recovery(oldToken));
        await kv().set(key.recovery(p.recoveryToken), p.id);
        await saveFamily(p);
      },
      async remove(p) {
        for (const other of await idsUnder(key.friends(p.id))) { await kv().del(key.friend(other, p.id)); await kv().del(key.friend(p.id, other)); }
        await removeAll(key.requests(p.id)); // requests to this family
        for (const k of await kv().list('freq:')) if (k.endsWith(`:${p.id}`)) await kv().del(k); // requests it sent
        await kv().del(key.familyInvite(p.inviteToken));
        await kv().del(key.recovery(p.recoveryToken));
        await kv().del(key.family(p.id));
      },
      addFriend: (id, friendId, since) => kv().set(key.friend(id, friendId), { since }),
      removeFriend: (id, friendId) => kv().del(key.friend(id, friendId)),
      addRequest: (toId, fromId, at) => kv().set(key.request(toId, fromId), { at }),
      removeRequest: (toId, fromId) => kv().del(key.request(toId, fromId)),
    },
    classes: {
      async add({ id, name, inviteToken, createdAt }) {
        await kv().set(key.group(id), { id, name, inviteToken, createdAt } satisfies StoredGroup);
        await kv().set(key.groupInvite(inviteToken), id);
      },
      byId: groupById,
      byInvite: (t) => behind(key.groupInvite(t), groupById),
      async addMember(groupId, familyId, joinedAt) {
        const k = key.member(groupId, familyId);
        if (!(await kv().get<GroupMember>(k))) await kv().set(k, { id: familyId, joinedAt } satisfies GroupMember);
      },
      removeMember: (groupId, familyId) => kv().del(key.member(groupId, familyId)),
    },
    plans: {
      async byId(id) {
        const doc = await kv().get<PlanDetails>(key.plan(id));
        if (!doc) return null;
        const answers = (await all<StoredRsvp>(key.answers(id))).sort((a, b) => a.since - b.since);
        return { ...doc, rsvps: answers.map(({ since: _, ...r }) => r) };
      },
      details: (id) => kv().get<PlanDetails>(key.plan(id)),
      ids: () => idsUnder(COMMUNITY_KEYS.plan),
      allDetails: () => all<PlanDetails>(COMMUNITY_KEYS.plan),
      save(p) { const { rsvps: _, ...doc } = p as PlanDetails & { rsvps?: Rsvp[] }; return kv().set(key.plan(p.id), doc); },
      async remove(id) { await removeAll(key.answers(id)); await kv().del(key.plan(id)); },
      async changeAnswer(planId, who, status, at) {
        const k = answerKey(planId, who), before = await kv().get<StoredRsvp>(k);
        if (before) await kv().set(k, { ...before, status, at } satisfies StoredRsvp);
        return !!before;
      },
      countAnswers: async (planId) => (await kv().list(key.answers(planId))).length,
      addAnswer: (planId, a) => kv().set(answerKey(planId, a), { ...a, since: nextSince() } satisfies StoredRsvp),
      removeAnswerOf: (planId, familyId) => kv().del(answerKey(planId, { profileId: familyId, firstName: '' })),
    },
  };
}
