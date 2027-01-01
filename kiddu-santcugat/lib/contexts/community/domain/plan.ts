import { dateOf, daysBetween } from '../../../time';
import { isMember, type Group } from './class-group';
import type { Profile } from './family';

export interface Rsvp { id: string; firstName: string; status: 'going' | 'maybe' | 'no'; profileId?: string; at: string }
export type Audience = 'link' | 'group' | 'friends';
/** An outing one family proposes to others. */
export interface Plan {
  id: string; organiserToken: string; organiserName: string; organiserProfileId?: string;
  title: string; itemId?: string; address?: string; groupId?: string;
  audience: Audience; invited: string[];
  start: string; note: string; createdAt: string; cancelled: boolean; rsvps: Rsvp[];
}
export interface NewPlan {
  title: string; itemId?: string; address?: string; groupId?: string; audience: Audience; invited: string[];
  start: string; note: string; organiserName: string; organiserProfileId?: string;
}

/** A plan lives until `deleteDays` days after its date. */
export function planExpired(plan: Pick<Plan, 'start'>, now: string, deleteDays: number): boolean {
  return daysBetween(dateOf(plan.start), dateOf(now)) > deleteDays;
}
export function planUpcoming(plan: Plan, now: string): boolean {
  return !plan.cancelled && dateOf(plan.start) >= dateOf(now);
}
export function goingCount(plan: Plan): number {
  return plan.rsvps.filter((r) => r.status === 'going').length;
}

export const isClock = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
export function validStart(date: unknown, time: unknown, now: string): string | null {
  if (typeof date !== 'string' || typeof time !== 'string') return null;
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !isClock(time)) return null;
  const d = daysBetween(dateOf(now), date);
  if (Number.isNaN(d) || d < 0 || d > 60) return null;
  return `${date}T${time}`;
}
/** An event has its own days: a plan for any other day would send friends to a closed door. */
export function startOnEventDay(days: string[], eventTime: string, date: string, time: string): string {
  return days.includes(date) && isClock(time) ? `${date}T${time}` : `${days[0]}T${eventTime}`;
}

/** Class playdates stay with the class; friends-only needs a profile and real connections; otherwise the private link. */
export function audienceFor(organiser: Profile | null, group: Group | null, wants: string, invited: string[]): Pick<Plan, 'audience' | 'invited' | 'groupId'> {
  if (organiser && group && isMember(group, organiser.id)) return { audience: 'group', invited: [], groupId: group.id };
  if (organiser && wants === 'friends') return { audience: 'friends', invited: invited.filter((id) => organiser.friendIds.includes(id)), groupId: undefined };
  return { audience: 'link', invited: [], groupId: undefined };
}

/**
 * Who may see a plan.
 * - link: anyone holding the private link
 * - group: members of the plan's class group
 * - friends: the organiser and the families they invited, as long as they are still connected
 * The organiser link always works.
 */
export function canViewPlan(plan: Plan, viewer: Profile | null, group: Group | null, organiserOk: boolean): boolean {
  if (organiserOk || plan.audience === 'link') return true;
  if (!viewer) return false;
  if (viewer.id === plan.organiserProfileId) return true;
  if (plan.audience === 'group') return !!group && isMember(group, viewer.id);
  return !!plan.organiserProfileId && plan.invited.includes(viewer.id) && viewer.friendIds.includes(plan.organiserProfileId);
}

export type PlanRole = 'organiser' | 'invited' | 'class';
export function planRole(plan: Plan, viewer: Profile): PlanRole {
  return plan.organiserProfileId === viewer.id ? 'organiser' : plan.audience === 'group' ? 'class' : 'invited';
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
