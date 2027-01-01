import type { Lang, Theme } from '../../../types';

export interface CasalChoice { casalId: string; turn: string; status: 'interested' | 'registered'; at: string }

/** One family. Everything a family does (class, friends, plans, casals) hangs off this. */
export interface Profile {
  id: string; secret: string;
  firstName: string; kidAges: number[]; interests: Theme[]; languages: Lang[];
  inviteToken: string;      // personal "connect with me" link
  recoveryToken: string;    // private link to use this profile on another phone
  groupIds: string[]; friendIds: string[]; requestIds: string[];
  casals: CasalChoice[]; shareCasals: boolean;
  createdAt: string;
}
/** What a family tells about itself. */
export interface ProfileInput { firstName: string; kidAges: number[]; interests: Theme[]; languages: Lang[] }

/** "4, 6" → [4, 6]. Ages 0–17, at most 6, no duplicates. Anything else is ignored. */
export function parseAges(raw: unknown): number[] {
  if (typeof raw !== 'string') return [];
  const out: number[] = [];
  for (const part of raw.split(/[,;&\s]+/)) {
    if (!/^\d{1,2}$/.test(part)) continue;
    const n = Number(part);
    if (n >= 0 && n <= 17 && !out.includes(n)) out.push(n);
  }
  return out.sort((a, b) => a - b).slice(0, 6);
}

/** A family matches an age when one child is within one year. Families that shared no ages never match. */
export function matchesAge(m: { kidAges: number[] }, age: number): boolean {
  return m.kidAges.some((a) => Math.abs(a - age) <= 1);
}

// ---------- connections ----------
/** A request can only go to a family you share a class with, so strangers cannot be spammed. */
export const mayRequest = (from: Profile, to: Profile) =>
  from.id !== to.id && !from.friendIds.includes(to.id) && from.groupIds.some((g) => to.groupIds.includes(g));
/** `from` sent a request that `me` has not answered yet. */
export const hasAsked = (me: Profile, from: Profile) => me.requestIds.includes(from.id);
/** A new friendship would take one of the two over the limit. */
export const friendsFull = (a: Profile, b: Profile, max: number) =>
  (!a.friendIds.includes(b.id) && a.friendIds.length >= max) || (!b.friendIds.includes(a.id) && b.friendIds.length >= max);

// ---------- casals ----------
const sameTurn = (casalId: string, turn: string) => (c: CasalChoice) => c.casalId === casalId && c.turn === turn;
export const findCasal = (p: Profile, casalId: string, turn: string) => p.casals.find(sameTurn(casalId, turn));
export const withoutCasal = (p: Profile, casalId: string, turn: string) => p.casals.filter((c) => !sameTurn(casalId, turn)(c));
