import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { store } from './store';
import { siteConfig } from './config';
import {
  canViewPlan, goingCount, planExpired, planRole, planUpcoming,
  type Audience, type CasalChoice, type Group, type GroupMember, type Plan, type PlanRole, type Profile, type Rsvp,
} from './social-logic';
import type { Lang, Theme } from './types';

export const newToken = (bytes = 16) => randomBytes(bytes).toString('base64url');
const gKey = (id: string) => `group:${id}`;
const giKey = (t: string) => `invite:${t}`;
const pKey = (id: string) => `plan:${id}`;
const fKey = (id: string) => `profile:${id}`;
const fiKey = (t: string) => `pinvite:${t}`;
const frKey = (t: string) => `recovery:${t}`;
// Each class member and each playdate answer is its own document, so parents who join or answer
// at the same moment never overwrite each other (the class and plan documents hold only what one person edits).
const mPrefix = (gid: string) => `gmember:${gid}:`;
const mKey = (gid: string, pid: string) => `${mPrefix(gid)}${pid}`;
const rPrefix = (planId: string) => `rsvp:${planId}:`;
/** One answer per family profile, or per first name (any case) for answers without a profile. */
const rKey = (planId: string, profileId: string | undefined, firstName: string) =>
  `${rPrefix(planId)}${profileId ? `f-${profileId}` : `n-${createHash('sha256').update(firstName.toLowerCase()).digest('hex').slice(0, 20)}`}`;
type StoredGroup = Omit<Group, 'members'>;
type StoredPlan = Omit<Plan, 'rsvps'>;
type StoredRsvp = Rsvp & { since: number };
/** Answer order (organiser first): wall-clock ms, strictly increasing within this server even inside one millisecond. */
let lastSince = 0;
const nextSince = () => (lastSince = Math.max(Date.now(), lastSince + 0.001));

// ---------- profiles ----------
export interface ProfileInput { firstName: string; kidAges: number[]; interests: Theme[]; languages: Lang[] }

export async function createProfile(i: ProfileInput, now: string): Promise<Profile> {
  const p: Profile = {
    id: newToken(10), secret: newToken(16), ...i, inviteToken: newToken(), recoveryToken: newToken(),
    groupIds: [], friendIds: [], requestIds: [], casals: [],
    shareCasals: !!siteConfig().casals.share_with_friends_default, createdAt: now,
  };
  await saveProfile(p);
  await store().set(fiKey(p.inviteToken), p.id);
  await store().set(frKey(p.recoveryToken), p.id);
  return p;
}
// Friendships and requests are documents of their own (one per direction), never part of the profile:
// a family saving its profile, two families asking at once, or an accept on the other side cannot overwrite each other.
const friendPrefix = (id: string) => `friend:${id}:`;
const friendKey = (id: string, other: string) => `${friendPrefix(id)}${other}`;
const reqPrefix = (to: string) => `freq:${to}:`;
const reqKey = (to: string, from: string) => `${reqPrefix(to)}${from}`;
const ids = async (prefix: string) => (await store().list(prefix)).map((k) => k.slice(prefix.length));
type StoredProfile = Omit<Profile, 'friendIds' | 'requestIds'> & { friendIds?: string[]; requestIds?: string[] };

/** Saves what the family itself edits; friends and requests are never written from here. */
export const saveProfile = (p: Profile) => { const { friendIds: _f, requestIds: _r, ...doc } = p; return store().set(fKey(p.id), doc); };
export async function profileById(id: string): Promise<Profile | null> {
  const doc = await store().get<StoredProfile>(fKey(id));
  if (!doc) return null;
  if (doc.friendIds?.length || doc.requestIds?.length) { // profiles saved before friends had their own documents
    for (const f of doc.friendIds ?? []) await store().set(friendKey(id, f), { since: doc.createdAt });
    for (const r of doc.requestIds ?? []) await store().set(reqKey(id, r), { at: doc.createdAt });
    const { friendIds: _f, requestIds: _r, ...rest } = doc;
    await store().set(fKey(id), rest);
  }
  const [friendIds, requestIds] = await Promise.all([ids(friendPrefix(id)), ids(reqPrefix(id))]);
  return { ...doc, friendIds, requestIds };
}
async function byToken(key: string) { const id = await store().get<string>(key); return id ? profileById(id) : null; }
export const profileByInvite = (t: string) => byToken(fiKey(t));
export const profileByRecovery = (t: string) => byToken(frKey(t));
export function profileFromCookie(cookie: string | undefined, load: (id: string) => Promise<Profile | null>) {
  if (!cookie) return Promise.resolve(null);
  const [id, secret] = cookie.split('.');
  return load(id ?? '').then((p) => (p && p.secret === secret ? p : null));
}
export const PROFILE_COOKIE = 'kiddu_p';
export const profileCookieValue = (p: Profile) => `${p.id}.${p.secret}`;

export async function rotateRecovery(p: Profile) {
  await store().del(frKey(p.recoveryToken));
  p.recoveryToken = newToken();
  await store().set(frKey(p.recoveryToken), p.id);
  await saveProfile(p);
}

// ---------- groups ----------
export async function createGroup(name: string, now: string): Promise<Group> {
  const g: Group = { id: newToken(12), name, inviteToken: newToken(), createdAt: now, members: [] };
  await store().set(gKey(g.id), { id: g.id, name, inviteToken: g.inviteToken, createdAt: now } satisfies StoredGroup);
  await store().set(giKey(g.inviteToken), g.id);
  return g;
}
/**
 * Classes and playdates saved before 19 Dec 2026 hold their members and answers inside the document. They move to
 * documents of their own on first read. The family's profile decides: whoever left the class or was deleted stays out.
 */
async function stillIn(profileId: string, groupId: string | undefined): Promise<boolean> {
  const p = await store().get<StoredProfile>(fKey(profileId));
  return !!p && (!groupId || p.groupIds.includes(groupId));
}
async function splitOldGroup({ members, ...g }: StoredGroup & { members?: GroupMember[] }): Promise<StoredGroup> {
  if (!members) return g;
  for (const m of members) if (!(await store().get(mKey(g.id, m.id))) && await stillIn(m.id, g.id)) await store().set(mKey(g.id, m.id), m);
  await store().set(gKey(g.id), g); // last, so a stop half-way is simply done again
  return g;
}
async function splitOldPlan({ rsvps, ...plan }: StoredPlan & { rsvps?: Rsvp[] }): Promise<StoredPlan> {
  if (!rsvps) return plan;
  for (const [i, r] of rsvps.entries()) {
    const key = rKey(plan.id, r.profileId, r.firstName);
    if (await store().get(key) || (r.profileId && !(await stillIn(r.profileId, plan.groupId)))) continue;
    await store().set(key, { ...r, since: i } satisfies StoredRsvp); // before every newer answer, in the old order
  }
  await store().set(pKey(plan.id), plan);
  return plan;
}

export async function groupById(id: string): Promise<Group | null> {
  const doc = await store().get<StoredGroup>(gKey(id));
  if (!doc) return null;
  const g = await splitOldGroup(doc);
  const members = await Promise.all((await store().list(mPrefix(id))).map((k) => store().get<GroupMember>(k)));
  return { ...g, members: members.filter((m): m is GroupMember => !!m).sort((a, b) => a.joinedAt.localeCompare(b.joinedAt)) };
}
export async function groupByInvite(token: string): Promise<Group | null> {
  const id = await store().get<string>(giKey(token));
  return id ? groupById(id) : null;
}
export async function joinGroup(g: Group, p: Profile, now: string) {
  if (!(await store().get<GroupMember>(mKey(g.id, p.id)))) await store().set(mKey(g.id, p.id), { id: p.id, joinedAt: now } satisfies GroupMember);
  if (!p.groupIds.includes(g.id)) { p.groupIds.push(g.id); await saveProfile(p); }
}

async function allPlanDocs(): Promise<StoredPlan[]> {
  const keys = await store().list('plan:');
  const docs = (await Promise.all(keys.map((k) => store().get<StoredPlan>(k)))).filter((p): p is StoredPlan => !!p);
  return Promise.all(docs.map(splitOldPlan));
}
const savePlanDoc = (plan: StoredPlan | Plan) => { const { rsvps: _, ...doc } = plan as Plan; return store().set(pKey(plan.id), doc); };
async function deletePlan(id: string) {
  for (const k of await store().list(rPrefix(id))) await store().del(k);
  await store().del(pKey(id));
}
/** Removes one family's answer from a plan (its answers always use the profile key). */
const dropProfileRsvp = (planId: string, profileId: string) => store().del(`${rPrefix(planId)}f-${profileId}`);

/** Removes the family from one group and from every answer in that group's plans. */
export async function leaveGroup(g: Group, p: Profile): Promise<void> {
  await store().del(mKey(g.id, p.id));
  p.groupIds = p.groupIds.filter((id) => id !== g.id);
  await saveProfile(p);
  for (const plan of (await allPlanDocs()).filter((x) => x.groupId === g.id)) {
    await dropProfileRsvp(plan.id, p.id);
    if (plan.organiserProfileId === p.id) { plan.organiserName = ''; plan.organiserProfileId = undefined; await savePlanDoc(plan); }
  }
}

// ---------- friends ----------
export async function connectFamilies(a: Profile, b: Profile): Promise<'ok' | 'limit' | 'self'> {
  if (a.id === b.id) return 'self';
  const max = siteConfig().profile.max_friends;
  if ((!a.friendIds.includes(b.id) && a.friendIds.length >= max) || (!b.friendIds.includes(a.id) && b.friendIds.length >= max)) return 'limit';
  for (const [x, y] of [[a, b], [b, a]] as const) {
    if (!x.friendIds.includes(y.id)) { await store().set(friendKey(x.id, y.id), { since: new Date().toISOString() }); x.friendIds.push(y.id); }
    await store().del(reqKey(x.id, y.id));
    x.requestIds = x.requestIds.filter((id) => id !== y.id);
  }
  return 'ok';
}
export async function disconnectFamilies(a: Profile, b: Profile) {
  for (const [x, y] of [[a, b], [b, a]] as const) {
    await store().del(friendKey(x.id, y.id));
    await store().del(reqKey(x.id, y.id));
    x.friendIds = x.friendIds.filter((id) => id !== y.id);
    x.requestIds = x.requestIds.filter((id) => id !== y.id);
  }
}
/** A request can only go to a family you share a class with, so strangers cannot be spammed. */
export async function requestConnection(from: Profile, to: Profile): Promise<boolean> {
  if (from.id === to.id || from.friendIds.includes(to.id)) return false;
  if (!from.groupIds.some((g) => to.groupIds.includes(g))) return false;
  if (!to.requestIds.includes(from.id)) { await store().set(reqKey(to.id, from.id), { at: new Date().toISOString() }); to.requestIds.push(from.id); }
  return true;
}
export async function declineRequest(me: Profile, fromId: string) {
  await store().del(reqKey(me.id, fromId));
  me.requestIds = me.requestIds.filter((id) => id !== fromId);
}

/** Erases the family: profile, class membership, connections, answers, and the plans it organised. */
export async function deleteFamily(p: Profile): Promise<void> {
  // Plans it organised go first: leaving a class would otherwise blank the organiser and keep the plan.
  for (const plan of await allPlanDocs()) {
    if (plan.organiserProfileId === p.id) await deletePlan(plan.id);
    else await dropProfileRsvp(plan.id, p.id);
  }
  for (const gid of [...p.groupIds]) { const g = await groupById(gid); if (g) await leaveGroup(g, p); }
  for (const fid of await ids(friendPrefix(p.id))) { await store().del(friendKey(fid, p.id)); await store().del(friendKey(p.id, fid)); }
  for (const k of await store().list(reqPrefix(p.id))) await store().del(k); // requests to this family
  for (const k of await store().list('freq:')) if (k.endsWith(`:${p.id}`)) await store().del(k); // requests it sent
  await store().del(fiKey(p.inviteToken));
  await store().del(frKey(p.recoveryToken));
  await store().del(fKey(p.id));
}

// ---------- casal plan ----------
export async function addCasal(p: Profile, casalId: string, turn: string, now: string) {
  if (!p.casals.some((c) => c.casalId === casalId && c.turn === turn)) {
    p.casals.push({ casalId, turn, status: 'interested', at: now });
    await saveProfile(p);
  }
}
export async function setCasalStatus(p: Profile, casalId: string, turn: string, status: CasalChoice['status']) {
  const c = p.casals.find((x) => x.casalId === casalId && x.turn === turn);
  if (c) { c.status = status; await saveProfile(p); }
}
export async function removeCasal(p: Profile, casalId: string, turn: string) {
  p.casals = p.casals.filter((x) => !(x.casalId === casalId && x.turn === turn));
  await saveProfile(p);
}

// ---------- plans ----------
export interface NewPlan {
  title: string; itemId?: string; address?: string; groupId?: string; audience: Audience; invited: string[];
  start: string; note: string; organiserName: string; organiserProfileId?: string;
}
export async function createPlan(p: NewPlan, now: string): Promise<Plan> {
  const plan: Plan = {
    id: newToken(), organiserToken: newToken(), organiserName: p.organiserName, organiserProfileId: p.organiserProfileId,
    title: p.title, itemId: p.itemId, address: p.address, groupId: p.groupId, audience: p.audience, invited: p.invited,
    start: p.start, note: p.note, createdAt: now, cancelled: false, rsvps: [],
  };
  await savePlanDoc(plan);
  await addRsvp(plan, p.organiserName, 'going', p.organiserProfileId, now);
  return (await readPlan(plan.id))!;
}

/** Loads a plan; plans past the retention period are deleted on first access. */
export async function getPlan(id: string, now: string): Promise<Plan | null> {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(id)) return null;
  const plan = await readPlan(id);
  if (!plan) return null;
  if (planExpired(plan, now, siteConfig().plans.delete_days_after_plan)) { await deletePlan(id); return null; }
  return plan;
}
async function readPlan(id: string): Promise<Plan | null> {
  const old = await store().get<StoredPlan>(pKey(id));
  if (!old) return null;
  const doc = await splitOldPlan(old);
  const rs = (await Promise.all((await store().list(rPrefix(id))).map((k) => store().get<StoredRsvp>(k)))).filter((r): r is StoredRsvp => !!r);
  return { ...doc, rsvps: rs.sort((a, b) => a.since - b.since).map(({ since: _, ...r }) => r) };
}

export const planExists = async (id: string) => !!(await store().get<StoredPlan>(pKey(id)));
/** Deletes the plan when it is past its deletion date (config plans.delete_days_after_plan). */
export async function purgePlanIfExpired(id: string, now: string): Promise<boolean> {
  const plan = await store().get<StoredPlan>(pKey(id));
  if (!plan || !planExpired(plan, now, siteConfig().plans.delete_days_after_plan)) return false;
  await deletePlan(id);
  return true;
}

export async function addRsvp(plan: Plan, firstName: string, status: Rsvp['status'], profileId: string | undefined, now: string): Promise<boolean> {
  const key = rKey(plan.id, profileId, firstName);
  const existing = await store().get<StoredRsvp>(key);
  if (existing) { await store().set(key, { ...existing, status, at: now } satisfies StoredRsvp); return true; }
  if ((await store().list(rPrefix(plan.id))).length >= siteConfig().plans.max_rsvps_per_plan) return false;
  await store().set(key, { id: newToken(6), firstName, status, profileId, at: now, since: nextSince() } satisfies StoredRsvp);
  return true;
}
export async function cancelPlan(plan: Plan) { await savePlanDoc({ ...plan, cancelled: true }); }

async function livePlans(now: string): Promise<Plan[]> {
  const out: Plan[] = [];
  for (const key of await store().list('plan:')) {
    const p = await getPlan(key.slice(5), now);
    if (p) out.push(p);
  }
  return out;
}

export async function upcomingGroupPlans(groupId: string, now: string): Promise<Plan[]> {
  return (await livePlans(now)).filter((p) => p.groupId === groupId && planUpcoming(p, now)).sort((a, b) => a.start.localeCompare(b.start));
}

/** Plans this family may see and that are still ahead: organised, invited to, or from one of their classes. */
export async function plansForProfile(p: Profile, now: string): Promise<{ plan: Plan; role: PlanRole }[]> {
  const groups = new Map<string, Group | null>();
  const out: { plan: Plan; role: PlanRole }[] = [];
  for (const plan of await livePlans(now)) {
    if (!planUpcoming(plan, now) || plan.audience === 'link' && plan.organiserProfileId !== p.id) continue;
    if (plan.groupId && !groups.has(plan.groupId)) groups.set(plan.groupId, await groupById(plan.groupId));
    if (canViewPlan(plan, p, plan.groupId ? groups.get(plan.groupId) ?? null : null, false)) out.push({ plan, role: planRole(plan, p) });
  }
  return out.sort((a, b) => a.plan.start.localeCompare(b.plan.start));
}

/** Items used in the group's plans with the number of families going. Counts only, never names. */
export function popularItems(plans: Plan[]): { itemId: string; title: string; families: number }[] {
  const map = new Map<string, { itemId: string; title: string; families: number }>();
  for (const p of plans) {
    if (!p.itemId) continue;
    const e = map.get(p.itemId) ?? { itemId: p.itemId, title: p.title, families: 0 };
    e.families += goingCount(p);
    map.set(p.itemId, e);
  }
  return [...map.values()].sort((a, b) => b.families - a.families);
}
