import type { Group } from './domain/class-group';
import type { Profile } from './domain/family';
import type { Plan, Rsvp } from './domain/plan';

/**
 * What families, classes and plans need from a store. Today: adapters/kv.ts.
 * Two parents often act in the same second, so what different people write never shares a document:
 * friendships, requests, class members and answers are each saved on their own.
 */
export interface FamilyRepository {
  byId(id: string): Promise<Profile | null>;
  byInvite(token: string): Promise<Profile | null>;
  byRecovery(token: string): Promise<Profile | null>;
  /** A new family, with its two private links. */
  add(p: Profile): Promise<void>;
  /** Saves what the family itself edits; friends and requests are never written from here. */
  save(p: Profile): Promise<void>;
  /** The old private link stops working, `p.recoveryToken` starts. */
  replaceRecovery(p: Profile, oldToken: string): Promise<void>;
  /** The profile, its links, its friendships and the requests from and to it. */
  remove(p: Profile): Promise<void>;
  addFriend(id: string, friendId: string, since: string): Promise<void>;
  removeFriend(id: string, friendId: string): Promise<void>;
  addRequest(toId: string, fromId: string, at: string): Promise<void>;
  removeRequest(toId: string, fromId: string): Promise<void>;
}
export interface ClassRepository {
  add(g: Group): Promise<void>;
  byId(id: string): Promise<Group | null>;
  byInvite(token: string): Promise<Group | null>;
  /** Joining again changes nothing. */
  addMember(groupId: string, familyId: string, joinedAt: string): Promise<void>;
  removeMember(groupId: string, familyId: string): Promise<void>;
}
/** A plan without its answers. */
export type PlanDetails = Omit<Plan, 'rsvps'>;
/** Who answers: a family profile, or a first name (any case) without one. */
export interface Answerer { profileId?: string; firstName: string }
export interface PlanRepository {
  /** With its answers, the organiser's first. */
  byId(id: string): Promise<Plan | null>;
  details(id: string): Promise<PlanDetails | null>;
  ids(): Promise<string[]>;
  allDetails(): Promise<PlanDetails[]>;
  /** Saves everything but the answers. */
  save(p: Plan | PlanDetails): Promise<void>;
  remove(id: string): Promise<void>;
  /** false: this family or name has not answered yet. */
  changeAnswer(planId: string, who: Answerer, status: Rsvp['status'], at: string): Promise<boolean>;
  countAnswers(planId: string): Promise<number>;
  addAnswer(planId: string, answer: Rsvp): Promise<void>;
  removeAnswerOf(planId: string, familyId: string): Promise<void>;
}

export interface CommunityPorts {
  families: FamilyRepository; classes: ClassRepository; plans: PlanRepository;
  /** An unguessable text for links and identifiers. */
  newToken: (bytes?: number) => string;
  /** The moment something is written (ISO). Rules about days use the `now` the caller gives instead. */
  timestamp: () => string;
  /** Asked each time: config/site.yaml, which tests may change. */
  rules: () => { maxFriends: number; shareCasalsByDefault: boolean; deletePlanAfterDays: number; maxAnswersPerPlan: number };
}
