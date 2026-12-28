/** Birthday parties: pure logic (no storage), shared by pages, API routes and unit tests. */
import { cleanName, cleanText } from './social-logic';
import { t } from './i18n';
import type { Lang } from './types';

export type GuestStatus = 'pending' | 'yes' | 'no';

export interface Sibling { name: string; food: string }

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

export interface PartyUpdate { id: string; at: string; text: string }
export type ChangeWhat = 'date' | 'time' | 'place';
export interface DetailChange { what: ChangeWhat; at: string; ms: number }

/** A family's question: only the host sees it until it is answered, then everyone does. */
export interface Question { id: string; at: string; text: string; name?: string; answer?: string; answeredAt?: string }

export const MAX_UPDATES = 30;
export const MAX_QUESTIONS = 100;

/** What changed between the saved party and the host's edit (date, time, place). */
type Details = Pick<Party, 'start' | 'venue'> & Partial<Party>;
export function detailChanges(before: Details, after: Details, now: string, ms: number): DetailChange[] {
  const out: DetailChange[] = [];
  if (before.start.slice(0, 10) !== after.start.slice(0, 10)) out.push({ what: 'date', at: now, ms });
  if (before.start.slice(11) !== after.start.slice(11) || (before.end ?? '') !== (after.end ?? '')) out.push({ what: 'time', at: now, ms });
  if (before.venue !== after.venue || (before.address ?? '') !== (after.address ?? '')) out.push({ what: 'place', at: now, ms });
  return out;
}

/** Which details changed after this guest answered (in a stable order). */
export function changedSince(p: Party, answeredMs?: number): ChangeWhat[] {
  if (!answeredMs) return [];
  const seen = new Set((p.changes ?? []).filter((c) => c.ms > answeredMs).map((c) => c.what));
  return (['date', 'time', 'place'] as const).filter((w) => seen.has(w));
}

/** Questions everyone may see: answered ones, oldest first. */
export const publicQuestions = (qs: Question[]) => qs.filter((q) => q.answer).sort((a, b) => a.at.localeCompare(b.at));

export const MAX_GUESTS = 60;
export const MAX_SIBLINGS = 3;

export const validDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export const validTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** "Pizza, Hot dog\nSandwich" → ["Pizza", "Hot dog", "Sandwich"] (trimmed, unique, at most 12). */
export function parseMenu(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/[\n,;]/)) {
    const s = cleanText(part, 40);
    if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out.slice(0, 12);
}

/** Party is deleted `days` after its day. */
export function partyExpired(p: Party, now: string, days: number): boolean {
  const day = Date.parse(`${p.start.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${now.slice(0, 10)}T00:00:00Z`);
  return today - day > days * 864e5;
}

export interface Answer {
  status: 'yes' | 'no';
  food?: string;
  siblings?: { name: string; food: string }[];
  adults?: number;
  parent?: string;
  note?: string;
}

export type AnswerError = 'status' | 'food' | 'sibling' | 'name';

/** Validates an answer against the menu. Returns the cleaned answer or the first problem. */
export function checkAnswer(p: Party, a: Answer): { ok: true; value: Answer } | { ok: false; error: AnswerError } {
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

export interface Counts { yes: number; no: number; pending: number; kids: number; adults: number }

/** yes/no/pending count invited children; kids = every child coming, siblings included. */
export function counts(p: Party): Counts {
  const c: Counts = { yes: 0, no: 0, pending: 0, kids: 0, adults: 0 };
  for (const g of p.guests) {
    c[g.status] += 1;
    if (g.status === 'yes') { c.kids += 1 + g.siblings.length; c.adults += g.adults; }
  }
  return c;
}

/** How many of each food, in menu order, siblings included. Choices no longer on the menu are listed last. */
export function foodTotals(p: Party): { food: string; n: number }[] {
  const n = new Map<string, number>(p.menu.map((m) => [m, 0]));
  for (const g of p.guests) {
    if (g.status !== 'yes') continue;
    for (const f of [g.food, ...g.siblings.map((s) => s.food)]) if (f) n.set(f, (n.get(f) ?? 0) + 1);
  }
  return [...n.entries()].map(([food, k]) => ({ food, n: k }));
}

const pad = (n: number) => String(n).padStart(2, '0');
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Calendar file. Without an end time the calendar entry lasts 2 hours. */
export function partyIcs(p: Party, url: string, title: string, nowIso: string): string {
  const [d, t] = p.start.split('T');
  const startLocal = `${d.replace(/-/g, '')}T${t.replace(':', '')}00`;
  let endLocal: string;
  if (p.end && validTime(p.end) && p.end > t) endLocal = `${d.replace(/-/g, '')}T${p.end.replace(':', '')}00`;
  else {
    const [h, m] = t.split(':').map(Number);
    const total = Math.min(h * 60 + m + 120, 23 * 60 + 59);
    endLocal = `${d.replace(/-/g, '')}T${pad(Math.floor(total / 60))}${pad(total % 60)}00`;
  }
  const stamp = nowIso.replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const location = [p.venue, p.address].filter(Boolean).join(', ');
  const news = (p.updates ?? []).slice(0, 5).map((u) => u.text);
  const description = [...news, url].join('\n\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kiddu//Party//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(title)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Madrid',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:party-${p.id}@kiddu`, `DTSTAMP:${stamp}`, `SEQUENCE:${(p.changes ?? []).length}`,
    `DTSTART;TZID=Europe/Madrid:${startLocal}`, `DTEND;TZID=Europe/Madrid:${endLocal}`,
    `SUMMARY:${icsText(title)}`, `LOCATION:${icsText(location)}`, `DESCRIPTION:${icsText(description)}`, `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

/** Google Maps search link for the venue (no coordinates needed). */
export const mapLink = (p: Party) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.venue, p.address].filter(Boolean).join(', '))}`;

/** "Laia is turning 7!" or "Laia's birthday party". */
export const partyTitle = (p: Party, lang: Lang) =>
  p.age ? t(lang, 'partyTurning', { name: p.honoree, age: p.age }) : t(lang, 'partyOf', { name: p.honoree });

/** One note as typed in the form. */
export const NOTE_LENGTH = 300;
const NOTE_JOIN = ' · ';
/** Stands where notes were left out because one child has too many (a brake on abuse); the host page explains it. */
export const NOTES_LEFT_OUT = '[…]';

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
 */
export function mergeAnswer(a: Answer, earlier: Guest | undefined, sent: Sent, maxNotes: number): Merged | 'many' {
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
  const repeat = sent.sameChild && !!earlier && Date.now() - (earlier.answeredMs ?? 0) < REPEAT_MS && sameAnswer(value, earlier);
  value.parent = a.parent ?? (sent.own || repeat ? earlier?.parent : undefined);
  return { value, note: !sent.clearNote ? null : remove ? 'removed' : 'kept' };
}
const REPEAT_MS = 15_000;
const sameAnswer = (a: Answer, g: Guest) => {
  const n = applyAnswer(g, a, '');
  return JSON.stringify([n.status, n.food, n.siblings, n.adults, n.note]) === JSON.stringify([g.status, g.food, g.siblings, g.adults, g.note]);
};
