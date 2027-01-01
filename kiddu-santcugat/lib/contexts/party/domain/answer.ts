import { cleanName, cleanText } from '../../shared/input';
import { MAX_GUESTS, pendingGuest, sameChild, type Guest, type Party, type Sibling } from './party';

/** What a family answers. */
export interface Answer {
  status: 'yes' | 'no';
  food?: string;
  siblings?: Sibling[];
  adults?: number;
  parent?: string;
  note?: string;
}
export type AnswerError = 'status' | 'food' | 'sibling' | 'name';

export const MAX_SIBLINGS = 3;
/** One note as typed in the form. */
export const NOTE_LENGTH = 300;
const NOTE_JOIN = ' · ';
/** Stands where notes were left out because one child has too many (a brake on abuse); the host page explains it. */
export const NOTES_LEFT_OUT = '[…]';

/** Validates an answer against the menu. Returns the cleaned answer or the first problem. */
export function checkAnswer(p: Pick<Party, 'menu'>, a: Answer): { ok: true; value: Answer } | { ok: false; error: AnswerError } {
  if (a.status !== 'yes' && a.status !== 'no') return { ok: false, error: 'status' };
  const parent = a.parent ? cleanName(a.parent) ?? undefined : undefined;
  const note = cleanText(a.note ?? '', NOTE_LENGTH) || undefined;
  if (a.status === 'no') return { ok: true, value: { status: 'no', parent, note, siblings: [], adults: 0 } };
  const needFood = p.menu.length > 0;
  if (needFood && (!a.food || !p.menu.includes(a.food))) return { ok: false, error: 'food' };
  const siblings: Sibling[] = [];
  for (const s of (a.siblings ?? []).slice(0, MAX_SIBLINGS)) {
    if (!s.name.trim() && !s.food) continue;
    const name = cleanName(s.name);
    if (!name && s.name.trim()) return { ok: false, error: 'name' };
    if (!name || (needFood && !p.menu.includes(s.food))) return { ok: false, error: 'sibling' };
    siblings.push({ name, food: needFood ? s.food : '' });
  }
  const adults = a.adults === undefined ? undefined : Math.max(0, Math.min(4, Math.floor(Number(a.adults) || 0))); // undefined: not said
  return { ok: true, value: { status: 'yes', food: needFood ? a.food : undefined, siblings, adults, parent, note } };
}

/** Applies a checked answer to a guest (a new answer replaces the old one completely). */
export function applyAnswer(g: Guest, a: Answer, now: string): Guest {
  return {
    ...g, status: a.status, food: a.status === 'yes' ? a.food : undefined,
    siblings: a.status === 'yes' ? a.siblings ?? [] : [], adults: a.status === 'yes' ? a.adults ?? 0 : 0,
    parent: a.parent, note: a.note, answeredAt: now,
  };
}

/**
 * The child an answer is for: one of the list, or a new name. The same name again (a second phone in the family) is the same child.
 * null: not on the list, or the list is full.
 */
export function childFor(p: Pick<Party, 'guests'>, guestId: string | null, newChild: string | null, newId: () => string): Guest | null {
  if (guestId) return p.guests.find((g) => g.id === guestId) ?? null;
  if (!newChild) return null;
  const known = p.guests.find((g) => sameChild(g.child, newChild));
  if (known) return known;
  return p.guests.length >= MAX_GUESTS ? null : { ...pendingGuest({ id: newId(), child: newChild }), addedByGuest: true };
}

/** The document of this child's answer. `answeredMs` only grows, so it tells two answers for the same child apart (see guest-proof.ts). */
export function recordAnswer(stored: Guest | undefined, { id, child, addedByGuest }: Guest, a: Answer, now: string, ms: number): Guest {
  const before = stored ?? { ...pendingGuest({ id, child }), ...(addedByGuest && { addedByGuest }) };
  return { ...applyAnswer({ ...before, child }, a, now), answeredMs: Math.max(ms, (stored?.answeredMs ?? 0) + 1) };
}

/** Adds a note after the others. Always possible; past `max` notes the ones in the middle go, never the first or the last. */
function addNote(notes: string | undefined, note: string | undefined, max: number): string | undefined {
  if (!note || !notes) return note || notes || undefined;
  if (notes === note || notes.endsWith(NOTE_JOIN + note)) return notes; // the same again (a double tap)
  const all = [...notes.split(NOTE_JOIN).filter((n) => n !== NOTES_LEFT_OUT), note];
  if (all.length <= max && !notes.includes(NOTES_LEFT_OUT)) return notes + NOTE_JOIN + note;
  const half = Math.floor(max / 2);
  return [...all.slice(0, half), NOTES_LEFT_OUT, ...all.slice(half).slice(-half)].join(NOTE_JOIN);
}

export interface Sent {
  /** This phone gave the latest answer for this child (proved by its cookie). */
  own: boolean;
  /** This phone answered for this child at some point. Not proved, so it may only decide things no guest can see. */
  sameChild: boolean;
  clearNote: boolean;
  /** Brothers and sisters the form showed when it was opened. */
  seenSiblings: string[];
}
export interface Merged { value: Answer; note: 'removed' | 'kept' | null }

/**
 * An answer for a child who may have been answered for before. Two rules:
 * 1. Nothing the sender gets back depends on what is private (notes, the parent's name, the number of adults).
 *    So a note is always accepted and only ever added; earlier ones go away only when the phone that answered last asks.
 * 2. A form may only erase what it showed. Brothers and sisters it did not show stay, an empty number of adults
 *    keeps the earlier one, and an empty parent's name keeps it on the same phone.
 * 'many' = more brothers and sisters than allowed. They are public, so the family can be asked to choose.
 * `ms`: the moment it arrives.
 */
export function mergeAnswer(a: Answer, earlier: Guest | undefined, sent: Sent, maxNotes: number, ms: number): Merged | 'many' {
  const remove = sent.own && sent.clearNote;
  const value: Answer = { ...a, note: addNote(remove ? undefined : earlier?.note, a.note, maxNotes) };
  if (a.status === 'yes') {
    const low = (n: string) => n.toLowerCase();
    const handled = new Set([...(a.siblings ?? []).map((s) => low(s.name)), ...sent.seenSiblings.map(low)]);
    value.siblings = [...(a.siblings ?? []), ...(earlier?.siblings ?? []).filter((s) => !handled.has(low(s.name)))];
    if (value.siblings.length > MAX_SIBLINGS) return 'many';
    value.adults = a.adults ?? earlier?.adults ?? 0;
  }
  // A second tap on Send arrives with the cookie from before the first one: same phone, same answer, seconds later.
  const repeat = sent.sameChild && !!earlier && ms - (earlier.answeredMs ?? 0) < REPEAT_MS && sameAnswer(value, earlier);
  value.parent = a.parent ?? (sent.own || repeat ? earlier?.parent : undefined);
  return { value, note: !sent.clearNote ? null : remove ? 'removed' : 'kept' };
}
const REPEAT_MS = 15_000;
const sameAnswer = (a: Answer, g: Guest) => {
  const n = applyAnswer(g, a, '');
  return JSON.stringify([n.status, n.food, n.siblings, n.adults, n.note]) === JSON.stringify([g.status, g.food, g.siblings, g.adults, g.note]);
};
