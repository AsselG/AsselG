import { createHash } from 'node:crypto';
import { store } from './store';
import { distanceKm } from './geo';
import { loadPlaces, matchPlace, norm } from './places';
import { dateOf } from './time';
import type { Item, Lang } from './types';

/** What the AI found, after our own checks. Same shape as a public Item, but the location may still be unknown. */
export type DraftItem = Omit<Item, 'lat' | 'lng'> & { lat: number | null; lng: number | null };
/** `start` at 00:00: the source gave no time. No title: it says cancelled. */
export type Says = { title?: string } & Partial<Pick<DraftItem, 'start' | 'end' | 'placeName' | 'address' | 'town' | 'lat' | 'lng' | 'price' | 'ageMin' | 'ageMax'>>;
export interface SourceRef {
  sourceId: string; url: string; excerpt: string; fetchedAt: string;
  /** Fingerprint of everything this source last said about the event (pipeline/feeds.ts factsOf). */
  facts?: string;
  /** The facts themselves, to show next to what an editor wrote. */
  says?: Says;
  /** Questions its text raises. Kept per source: what one page announces, another page does not take back. */
  asks?: string[];
  /** Until when it lasts, as this source last said; an editor may have corrected the item to something else. */
  until?: string;
}
export interface Evidence { title: string | null; date: string | null; price: string | null; age: string | null; place: string | null }

export interface Draft {
  id: string; key: string;
  /** withdrawn: the source took it off (cancelled, moved); published again if it comes back. */
  status: 'pending' | 'published' | 'rejected' | 'withdrawn';
  item: DraftItem; evidence: Evidence; issues: string[]; confidence: number;
  model: string; sources: SourceRef[]; runId: string;
  createdAt: string; updatedAt: string; edited?: boolean;
  rejectReason?: string; origin?: 'auto' | 'editor';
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
  /** None of its sources is read any more, so nobody would notice a cancellation: the editor was told. */
  unread?: boolean;
}

export interface SourceResult {
  id: string; name: string; url: string;
  status: 'ok' | 'unchanged' | 'blocked-robots' | 'blocklisted' | 'error' | 'invalid-output' | 'skipped-budget' | 'disabled' | 'needs-ai' | 'not-due';
  error?: string; extracted: number; queued: number; published: number; rejected: number;
}
export interface RunReport {
  runId: string; area: string; startedAt: string; finishedAt: string; budgetReached: boolean;
  aiCalls: Record<string, number> & { total: number };
  tokens: { input: number; output: number }; costEur: number;
  totals: { fetched: number; changed: number; extracted: number; published: number; queued: number; rejected: number; unchanged: number; skipped: number; escalated: number; invalid: number; freshnessChecked: number; withdrawn?: number };
  sources: SourceResult[];
}

const nrm = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Same title, same start, same place (or town) = the same event, whichever site it came from. */
export function dedupeKey(i: { title: string; start: string | null; placeName: string | null; town: string }): string {
  return [nrm(i.title), i.start ?? '', nrm(i.placeName) || nrm(i.town)].join('|');
}
export const draftIdOf = (key: string) => createHash('sha1').update(key).digest('hex').slice(0, 16);
export const itemIdOf = (draftId: string) => `s-${draftId}`;
export const firstText = (l: Partial<Record<Lang, string>> | undefined) => (l ? Object.values(l)[0] ?? '' : '');

const k = { draft: (id: string) => `draft:${id}`, run: (id: string) => `run:${id}`, page: (url: string) => `page:${createHash('sha1').update(url).digest('hex')}` };

export const getDraft = (id: string) => store().get<Draft>(k.draft(id));
export const saveDraft = (d: Draft) => store().set(k.draft(d.id), d);
export async function listDrafts(status?: Draft['status']): Promise<Draft[]> {
  const all = await Promise.all((await store().list('draft:')).map((x) => store().get<Draft>(x)));
  return all.filter((d): d is Draft => !!d && (!status || d.status === status));
}
/** Writes (or with null deletes) a draft only if it is still what the caller read (`was`, JSON). false: someone changed it meanwhile. */
export async function replaceDraft(id: string, next: Draft | null, was: string | undefined): Promise<boolean> {
  const same = (cur: Draft | null) => (cur ? JSON.stringify(cur) : undefined) === was;
  if (next) return !!(await store().update<Draft>(k.draft(id), (cur) => (same(cur) ? next : null)));
  if (!same(await getDraft(id))) return false;
  await store().del(k.draft(id));
  return true;
}

/** Everything published, in one document: the home page reads it on every visit, so it must not cost one read per event. */
const ITEMS = 'catalogue:items';
type Items = Record<string, Item>;
export const listItems = async (): Promise<Item[]> => Object.values((await store().get<Items>(ITEMS)) ?? {});
export const getItem = async (id: string): Promise<Item | null> => (await store().get<Items>(ITEMS))?.[id] ?? null;
/** `was`: the items as the caller read them (JSON). What someone else changed since then is left alone. */
export async function changeItems(put: Item[], remove: string[] = [], was?: Map<string, string>) {
  if (!put.length && !remove.length) return;
  await store().update<Items>(ITEMS, (cur) => {
    const next = { ...cur }, mine = (id: string) => !was || (next[id] ? JSON.stringify(next[id]) : undefined) === was.get(id);
    for (const id of remove) if (mine(id)) delete next[id];
    for (const i of put) if (mine(i.id)) next[i.id] = i;
    return next;
  });
}
export const saveItem = (i: Item) => changeItems([i]);
export const deleteItem = (id: string) => changeItems([], [id]);
export const saveRun = (r: RunReport) => store().set(k.run(r.runId), r);
export async function listRuns(): Promise<RunReport[]> {
  const all = (await Promise.all((await store().list('run:')).map((x) => store().get<RunReport>(x)))).filter((r): r is RunReport => !!r);
  return all.sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.runId.localeCompare(a.runId));
}
export interface PageCache { url: string; hash: string; fetchedAt: string }
export const getPageCache = (url: string) => store().get<PageCache>(k.page(url));
export const savePageCache = (p: PageCache) => store().set(k.page(p.url), p);

/** AI spend in the calendar month of `now` (euros). */
export async function monthSpend(now: string): Promise<number> {
  const month = now.slice(0, 7);
  return (await listRuns()).filter((r) => r.startedAt.slice(0, 7) === month).reduce((s, r) => s + r.costEur, 0);
}

export class PublishError extends Error {}

/** The public item for a draft. A location is required: families find things on the map. */
export function itemOf(d: Draft, origin: 'auto' | 'editor', now: string): Item {
  if (d.item.lat == null || d.item.lng == null) throw new PublishError('needs a location');
  return { ...d.item, lat: d.item.lat, lng: d.item.lng, id: itemIdOf(d.id), status: 'published', origin, sources: d.sources.map((s) => s.url), lastChecked: origin === 'auto' ? d.item.lastChecked : dateOf(now) };
}
/** The question "the source changed": asked by the daily job, answered when the editor saves or publishes. */
export const CHANGED = 'changed at the source after you decided';
/** Remembers what the sources said at the moment of an editor's decision. Unknown (older drafts) counts as "look again". */
export const decide = (d: Draft) => {
  d.issues = d.issues.filter((x) => !x.startsWith(ASK + CHANGED));
  d.decided = Object.fromEntries(d.sources.map((s) => [s.url, s.facts ?? '']));
  d.read = Object.fromEntries(d.sources.map((s) => [s.url, s.excerpt]));
};
/** A text in sentences and lines; `fresh`: not in the text of before. */
export function newParts(text: string, before: string | undefined): { text: string; fresh: boolean }[] {
  const parts = (t: string) => t.split(/(?<=[.!?]\s)|(?<=\n)/), known = new Set(before === undefined ? [] : parts(before).map((x) => norm(x)));
  return parts(text).map((x) => ({ text: x, fresh: before !== undefined && !!norm(x) && !known.has(norm(x)) }));
}
/** Changes whenever the source says something else, or somebody else changed the draft: an old page must not decide on a new draft. */
export const seenOf = (d: Draft) => {
  const { lastChecked: _, ...item } = d.item; // the day it was read changes every morning
  return createHash('sha1').update(JSON.stringify([d.status, item, d.issues, d.cancelledBy, d.sources.map((s) => [s.url, s.excerpt, s.facts])])).digest('hex').slice(0, 16);
};
const day = (t: string | undefined) => (t ?? '').slice(0, 10), clock = (t: string | undefined) => (t ?? '').slice(11);
const noTime = (i: Says) => clock(i.start) === '00:00';
/** The clock time an editor filled in; a source without a time does not take it away. */
const filledIn = (theirs: Says, mine?: Says) => (noTime(theirs) && mine?.start && !noTime(mine) ? clock(mine.start) : '');
const when = (i: Says, mine?: Says) => {
  if (!i.start) return 'no date';
  if (!noTime(i)) return `${i.start.replace('T', ' ')}${i.end ? ` to ${i.end.replace('T', ' ')}` : ''}`;
  return `${day(i.start)}${i.end && day(i.end) !== day(i.start) ? ` to ${day(i.end)}` : ''} (no time given${filledIn(i, mine) ? `; ${filledIn(i, mine)} from the draft stays` : ''})`;
};
/** Kilometres between two points, when both are known. */
const apart = (a: Says, b?: Says) => (a.lat == null || a.lng == null || b?.lat == null || b.lng == null ? null : distanceKm(a.lat, a.lng, b.lat, b.lng));
export const SAME_POINT_KM = 0.15;
const ages = (i: Says) => (i.ageMin == null && i.ageMax == null ? 'not given' : `${i.ageMin ?? 0} to ${i.ageMax ?? '…'}`);
/** "Pl. Joan Borràs" is "Plaça de Joan Borràs" (data/places.json). */
const samePlace = (a: string, b: string) => { const known = (x: string) => matchPlace(loadPlaces(), x)?.id; return norm(a) === norm(b) || (!!known(a) && known(a) === known(b)); };
/** What can differ between an editor's version and the source's. `same`: nothing to choose (also when the source does not say). */
const GROUPS: { key: string; label: string; show: (i: Says, mine?: Says) => string; same: (theirs: Says, mine: Says) => boolean; take: (theirs: Says, mine: Says) => Partial<DraftItem> }[] = [
  { key: 'title', label: 'Title', show: (i) => i.title ?? '', same: (a, b) => a.title === undefined || norm(a.title) === norm(b.title ?? ''), take: () => ({}) },
  { key: 'when', label: 'When', show: when,
    same: (a, b) => (noTime(a) ? day(a.start) === day(b.start) && day(a.end ?? a.start) === day(b.end ?? b.start) : a.start === b.start && (a.end ?? '') === (b.end ?? '')),
    take: (a, b) => {
      const at = filledIn(a, b), first = day(a.start), last = day(a.end ?? a.start), until = clock(b.end);
      if (!at) return { start: a.start, end: a.end };
      return { start: `${first}T${at}`, end: last !== first ? `${last}T${until || '23:59'}` : until > at ? `${first}T${until}` : undefined };
    } },
  { key: 'where', label: 'Where', show: (i, b) => `${i.placeName ?? 'no place given'}${i.lat == null ? ' (not on the map)' : (apart(i, b) ?? 0) < SAME_POINT_KM ? '' : `, ${apart(i, b)!.toFixed(1)} km from the draft's point (${i.lat.toFixed(4)}, ${i.lng!.toFixed(4)})`}`,
    same: (a, b) => samePlace(a.placeName ?? '', b.placeName ?? '') && (a.lat == null || a.lng == null || (apart(a, b) ?? Infinity) < SAME_POINT_KM),
    take: (a) => ({ placeName: a.placeName, address: a.address, lat: a.lat ?? null, lng: a.lng ?? null, ...(a.town && { town: a.town }) }) },
  { key: 'price', label: 'Price', show: (i) => (i.price == null ? 'not given' : `€${i.price}`), same: (a, b) => a.price == null || a.price === b.price, take: (a) => ({ price: a.price }) },
  { key: 'age', label: 'Age', show: ages, same: (a, b) => (a.ageMin == null && a.ageMax == null) || (a.ageMin === b.ageMin && a.ageMax === b.ageMax), take: (a) => ({ ageMin: a.ageMin, ageMax: a.ageMax }) },
];
/** Do two sources name the same day, time and place? One that leaves something out does not contradict the other. */
export const agree = (a: Says, b: Says) => GROUPS.filter((g) => g.key === 'when' || g.key === 'where').every((g) => g.same(a, b) || g.same(b, a));
export interface Difference { key: string; label: string; mine: string; theirs: { label: string; says: Says; map?: string }[] }
/** Where the draft (as an editor left it) and its sources say something else now. An editor chooses before publishing. */
export function differences(d: Draft): Difference[] {
  const mine: Says = { ...d.item, title: firstText(d.item.title) };
  return GROUPS.flatMap((g) => {
    const theirs = d.sources.flatMap((s) => (s.says && !g.same(s.says, mine) ? [{ label: g.show(s.says, mine), says: s.says, ...(g.key === 'where' && s.says.lat != null && { map: `https://www.openstreetmap.org/?mlat=${s.says.lat}&mlon=${s.says.lng}#map=17/${s.says.lat}/${s.says.lng}` }) }] : []));
    const unique = theirs.filter((t, n) => theirs.findIndex((x) => x.label === t.label) === n);
    return unique.length ? [{ key: g.key, label: g.label, mine: g.show(mine), theirs: unique }] : [];
  });
}
/** Puts the source's version of one difference into the draft. */
export function takeTheirs(d: Draft, key: string, says: Says) {
  if (key === 'title') d.item.title = { [d.item.originalLanguage ?? 'ca']: says.title! };
  else Object.assign(d.item, GROUPS.find((g) => g.key === key)!.take(says, { ...d.item, title: undefined }));
}
/** When and where, in one line: as the sources say now, or the draft itself when they do not say. */
export const nowSays = (d: Draft) => {
  const all = d.sources.flatMap((s) => (s.says ? [s.says] : []));
  return [...new Set((all.length ? all : [{ start: d.item.start, end: d.item.end, placeName: d.item.placeName }]).map((i) => `${when(i)}, ${i.placeName ?? 'no place given'}`))].join(' / ');
};
export class ChangedError extends Error {}

// In all three the draft (the decision) is written before the public item, so a run at the same moment sees the decision first.
/** `was`: the draft as the caller read it (JSON); if it changed since, nothing is published (ChangedError). */
export async function publishDraft(d: Draft, origin: 'auto' | 'editor', now: string, was?: string): Promise<Item> {
  const item = itemOf(d, origin, now);
  d.status = 'published'; d.origin = origin; d.updatedAt = now;
  if (origin === 'editor') { d.held = undefined; if (!d.cancelledBy?.length) d.confirmed = undefined; d.issues = d.issues.filter((x) => !x.startsWith(ASK)); decide(d); }
  if (was === undefined) await saveDraft(d); else if (!(await replaceDraft(d.id, d, was))) throw new ChangedError('changed meanwhile');
  await saveItem(item);
  return item;
}

/** Issues that ask the editor to look again; publishing answers them. */
export const ASK = 'Check: ';

export const SECOND = 'a second entry with the same title, day and place says "cancelled"';
/** Off the site again: what its texts raise is an open question again, although an editor answered it before. */
const reopen = (d: Draft) => { d.issues = [...new Set([...d.issues, ...d.sources.flatMap((x) => x.asks ?? []), ...(Object.keys(d.second ?? {}).length ? [ASK + SECOND] : [])])]; };

/** The last day it takes place, for the editor or for any source: a refused event that moved to next week is not over. */
export const lastDay = (d: Draft) => [d.item.end ?? d.item.start ?? '', ...d.sources.map((x) => x.until ?? '')].sort().pop()!.slice(0, 10);

/** An editor takes an item off the public site; the draft goes back to the queue and stays there until an editor decides. */
export async function unpublish(itemId: string, now: string) {
  const d = await getDraft(itemId.replace(/^s-/, ''));
  if (d) { d.status = 'pending'; d.origin = undefined; d.held = true; d.confirmed = undefined; d.updatedAt = now; reopen(d); await saveDraft(d); }
  await deleteItem(itemId);
}

/** Never shown to families, also when it had already published itself. */
export async function rejectDraft(d: Draft, reason: string, now: string) {
  d.status = 'rejected'; d.rejectReason = reason; d.confirmed = undefined; d.updatedAt = now; reopen(d);
  await saveDraft(d);
  await deleteItem(itemIdOf(d.id));
}
