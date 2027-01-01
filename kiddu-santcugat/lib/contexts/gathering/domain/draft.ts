import { createHash } from 'node:crypto';
import { dateOf } from '../../../time';
import type { Item, Lang } from '../../../types';
import { answer, ASK, isQuestion, SECOND } from './questions';
import { norm } from './venues';

/**
 * A draft is one event or place on its way from a source to families, with everything an editor decided about it.
 * Drafts are plain data, not classes: the store compares them as JSON to notice that somebody else was faster.
 * The functions below are the only rules for changing their status.
 */

/** What the AI found, after our own checks. Same shape as a public Item, but the location may still be unknown. */
export type DraftItem = Omit<Item, 'lat' | 'lng'> & { lat: number | null; lng: number | null };
/** `start` at 00:00: the source gave no time. No title: it says cancelled. */
export type Says = { title?: string } & Partial<Pick<DraftItem, 'start' | 'end' | 'placeName' | 'address' | 'town' | 'lat' | 'lng' | 'price' | 'ageMin' | 'ageMax'>>;
export interface SourceRef {
  sourceId: string; url: string; excerpt: string; fetchedAt: string;
  /** Fingerprint of everything this source last said about the event (pipeline/feeds.ts factsOf). */
  facts?: string;
  /** The facts themselves, to show next to what an editor wrote. Of a place on the map only where it is. */
  says?: Says;
  /** Questions its text raises. Kept per source: what one page announces, another page does not take back. */
  asks?: string[];
  /** The feed got another address since it last listed this event: the day the run noticed (`true`: not known). */
  moved?: string | true;
  /** Until when it lasts, as this source last said; an editor may have corrected the item to something else. */
  until?: string;
}
export interface Evidence { title: string | null; date: string | null; price: string | null; age: string | null; place: string | null }
export type Origin = 'auto' | 'editor';

export interface Draft {
  id: string; key: string;
  /** withdrawn: the source took it off (cancelled, moved); published again if it comes back. */
  status: 'pending' | 'published' | 'rejected' | 'withdrawn';
  item: DraftItem; evidence: Evidence; issues: string[]; confidence: number;
  model: string; sources: SourceRef[]; runId: string;
  createdAt: string; updatedAt: string; edited?: boolean;
  rejectReason?: string; origin?: Origin;
  /** An editor took it off the site: it never publishes itself again. */
  held?: boolean;
  /** The source's own numbers for this event: titles, times and places change, these do not. */
  feedIds?: string[];
  /** Pages that say it is cancelled. Only those pages can take it back. */
  cancelledBy?: string[];
  /** An editor checked that it takes place although its source says cancelled. */
  confirmed?: boolean;
  /** What each source (by page) said when an editor decided. When a source says something else, the editor is asked again. */
  decided?: Record<string, string>;
  /** The text of each source when an editor decided, to show what is new in it. */
  read?: Record<string, string>;
  /** Second entries (by number) that say this event is cancelled, and what they said when the editor was asked. */
  second?: Record<string, string>;
  /** The town's feed (or its only source) is not read any more, so nobody would notice a cancellation: the editor was told. */
  unread?: boolean;
}

/** A draft cannot go public without a point on the map. */
export class PublishError extends Error {}
/** Somebody else changed the draft since the caller read it. */
export class ChangedError extends Error {}

// ---------- identity ----------
/** Same title, same start, same place (or town) = the same event, whichever site it came from. */
export function dedupeKey(i: { title: string; start: string | null; placeName: string | null; town: string }): string {
  return [norm(i.title), i.start ?? '', norm(i.placeName ?? '') || norm(i.town)].join('|');
}
export const draftIdOf = (key: string) => createHash('sha1').update(key).digest('hex').slice(0, 16);
export const itemIdOf = (draftId: string) => `s-${draftId}`;
/** The draft behind a public item. */
export const draftIdOfItem = (itemId: string) => itemId.replace(/^s-/, '');
/** Changes whenever the source says something else, or somebody else changed the draft: an old page must not decide on a new draft. */
export const seenOf = (d: Draft) => {
  const { lastChecked: _, ...item } = d.item; // the day it was read changes every morning
  return createHash('sha1').update(JSON.stringify([d.status, item, d.issues, d.cancelledBy, d.sources.map((s) => [s.url, s.excerpt, s.facts ?? s.says])])).digest('hex').slice(0, 16);
};

// ---------- reading ----------
export const firstText = (l: Partial<Record<Lang, string>> | undefined) => (l ? Object.values(l)[0] ?? '' : '');
/** The last day it takes place, for the editor or for any source: a refused event that moved to next week is not over. */
export const lastDay = (d: Draft) => [d.item.end ?? d.item.start ?? '', ...d.sources.map((x) => x.until ?? '')].sort().pop()!.slice(0, 10);
export const hasSecondEntry = (d: Draft) => Object.keys(d.second ?? {}).length > 0;
/** A text in sentences and lines; `fresh`: not in the text of before. */
export function newParts(text: string, before: string | undefined): { text: string; fresh: boolean }[] {
  const parts = (t: string) => t.split(/(?<=[.!?]\s)|(?<=\n)/);
  const known = new Set(before === undefined ? [] : parts(before).map((x) => norm(x)));
  return parts(text).map((x) => ({ text: x, fresh: before !== undefined && !!norm(x) && !known.has(norm(x)) }));
}
/** The public item for a draft. A location is required: families find things on the map. */
export function itemOf(d: Draft, origin: Origin, now: string): Item {
  if (d.item.lat == null || d.item.lng == null) throw new PublishError('needs a location');
  return {
    ...d.item, lat: d.item.lat, lng: d.item.lng, id: itemIdOf(d.id), status: 'published', origin, sources: d.sources.map((s) => s.url),
    lastChecked: origin === 'auto' ? d.item.lastChecked : dateOf(now),
  };
}

// ---------- decisions ----------
/** Remembers what the sources said at the moment of an editor's decision. Unknown (older drafts) counts as "look again". */
export function decide(d: Draft) {
  answer(d, 'changed');
  d.decided = Object.fromEntries(d.sources.map((s) => [s.url, s.facts ?? '']));
  d.read = Object.fromEntries(d.sources.map((s) => [s.url, s.excerpt]));
}
/** An editor's publication answers every open question; the daily job's answers none, because it needs a draft without any. */
export function markPublished(d: Draft, origin: Origin, now: string) {
  d.status = 'published'; d.origin = origin; d.updatedAt = now;
  if (origin === 'auto') return;
  d.held = undefined;
  if (!d.cancelledBy?.length) d.confirmed = undefined;
  d.issues = d.issues.filter((x) => !isQuestion(x));
  decide(d);
}
/** Off the site again: what its texts raise is an open question again, although an editor answered it before. */
function reopen(d: Draft) {
  d.issues = [...new Set([...d.issues, ...d.sources.flatMap((x) => x.asks ?? []), ...(hasSecondEntry(d) ? [ASK + SECOND] : [])])];
}
/** An editor took it off: back to the queue, where it stays until an editor decides. */
export function markTakenOff(d: Draft, now: string) {
  d.status = 'pending'; d.origin = undefined; d.held = true; d.confirmed = undefined; d.updatedAt = now;
  reopen(d);
}
/** Never shown to families, also when it had already published itself. */
export function markRejected(d: Draft, reason: string, now: string) {
  d.status = 'rejected'; d.rejectReason = reason; d.confirmed = undefined; d.updatedAt = now;
  reopen(d);
}
