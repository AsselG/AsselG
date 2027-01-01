import { dateOf, daysBetween } from '../../../time';

export type GuestStatus = 'pending' | 'yes' | 'no';
export interface Sibling { name: string; food: string }

/** An invited child, with the latest answer given for it. */
export interface Guest {
  id: string;
  child: string;            // invited child's first name
  status: GuestStatus;
  food?: string;            // the invited child's food choice
  siblings: Sibling[];      // brothers/sisters coming too
  adults: number;           // adults staying
  parent?: string;          // who answered (first name)
  note?: string;            // private: only the host sees it
  answeredAt?: string;
  answeredMs?: number;      // wall clock in ms, to order an answer against later changes
  addedByGuest?: boolean;   // a parent added this child (was not on the host's list)
}

export interface Party {
  id: string;
  honoree: string;          // the birthday child's first name
  age?: number;
  hostName?: string;
  start: string;            // local time, 'YYYY-MM-DDTHH:MM' (Europe/Madrid)
  end?: string;             // 'HH:MM' on the same day
  venue: string;
  address?: string;
  message?: string;
  rsvpBy?: string;          // 'YYYY-MM-DD'
  menu: string[];            // may be empty: then nobody is asked for food
  guests: Guest[];
  createdAt: string;
  kind?: 'birthday';         // the template it was made with (businesses come later)
  hostKeyHash?: string;      // sha-256 of the private host link key (parties made by any parent)
  updates?: PartyUpdate[];   // posts from the host, newest first, instead of group chat messages
  changes?: DetailChange[];  // when the date, time or place changed (so guests who answered are told)
  image?: { id: string; type: string }; // invitation picture (bytes stored apart, metadata removed)
}
/** What the host fills in. */
export type PartyDetails = Omit<Party, 'id' | 'guests' | 'createdAt' | 'hostKeyHash' | 'updates' | 'changes'>;
export interface Invited { id: string; child: string }
/** What the host decides, kept as one document. Each family's answer is kept apart, so an answer never overwrites the host's work or another family's. */
export type HostSide = Omit<Party, 'guests'> & { invited: Invited[] };

export interface PartyUpdate { id: string; at: string; text: string }
export type ChangeWhat = 'date' | 'time' | 'place';
export interface DetailChange { what: ChangeWhat; at: string; ms: number }

export const MAX_GUESTS = 60;
export const MAX_UPDATES = 30;
const MAX_CHANGES = 20;

export const pendingGuest = ({ id, child }: Invited): Guest => ({ id, child, status: 'pending', siblings: [], adults: 0 });
/** The same first name, however it is written. */
export const sameChild = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The party as everyone sees it: the host's list in its order, then the children families added themselves. */
export function withAnswers({ invited, ...rest }: HostSide, answers: Guest[]): Party {
  const given = new Map(answers.map((g) => [g.id, g]));
  const listed = invited.map((i) => ({ ...(given.get(i.id) ?? pendingGuest(i)), child: i.child }));
  return { ...rest, guests: [...listed, ...[...given.values()].filter((g) => g.addedByGuest && !invited.some((i) => i.id === g.id))] };
}

/** A party is deleted `days` after its day. */
export const partyExpired = (p: Pick<Party, 'start'>, now: string, days: number) => daysBetween(dateOf(p.start), dateOf(now)) > days;

// ---------- what the host changes ----------
type WhenAndWhere = Pick<Party, 'start' | 'venue'> & Partial<Party>;
/** What changed between the saved party and the host's edit (date, time, place). */
export function detailChanges(before: WhenAndWhere, after: WhenAndWhere, now: string, ms: number): DetailChange[] {
  const out: DetailChange[] = [];
  if (before.start.slice(0, 10) !== after.start.slice(0, 10)) out.push({ what: 'date', at: now, ms });
  if (before.start.slice(11) !== after.start.slice(11) || (before.end ?? '') !== (after.end ?? '')) out.push({ what: 'time', at: now, ms });
  if (before.venue !== after.venue || (before.address ?? '') !== (after.address ?? '')) out.push({ what: 'place', at: now, ms });
  return out;
}
/** Which details changed after this guest answered (in a stable order). */
export function changedSince(p: Pick<Party, 'changes'>, answeredMs?: number): ChangeWhat[] {
  if (!answeredMs) return [];
  const seen = new Set((p.changes ?? []).filter((c) => c.ms > answeredMs).map((c) => c.what));
  return (['date', 'time', 'place'] as const).filter((w) => seen.has(w));
}
/** New details; a changed date, time or place is remembered, so families who answered before are told. */
export const withDetails = (h: HostSide, next: PartyDetails, now: string, ms: number): HostSide =>
  ({ ...h, ...next, changes: [...(h.changes ?? []), ...detailChanges(h, { ...h, ...next }, now, ms)].slice(-MAX_CHANGES) });
export const withUpdate = (h: HostSide, u: PartyUpdate): HostSide => ({ ...h, updates: [u, ...(h.updates ?? [])].slice(0, MAX_UPDATES) });
export const withoutUpdate = (h: HostSide, id: string): HostSide => ({ ...h, updates: (h.updates ?? []).filter((u) => u.id !== id) });
/** Names already on the list, or added by a family, are skipped; the list stops at the limit. */
export function withInvited(h: HostSide, more: Invited[], addedByFamilies: string[]): HostSide {
  const invited = [...h.invited], names = [...invited.map((g) => g.child), ...addedByFamilies];
  for (const g of more) {
    if (names.length >= MAX_GUESTS || names.some((n) => sameChild(n, g.child))) continue;
    invited.push(g);
    names.push(g.child);
  }
  return { ...h, invited };
}
export const withoutInvited = (h: HostSide, id: string): HostSide => ({ ...h, invited: h.invited.filter((g) => g.id !== id) });
