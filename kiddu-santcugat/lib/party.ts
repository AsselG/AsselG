import 'server-only';
import { store } from './store';
import { siteConfig } from './config';
import { newToken } from './social';
import { createHash, timingSafeEqual } from 'node:crypto';
import { applyAnswer, detailChanges, MAX_GUESTS, MAX_QUESTIONS, MAX_UPDATES, mergeAnswer, partyExpired, type Answer, type Guest, type Merged, type Sent, type Party, type Question } from './party-logic';

// The party document holds what the host writes; each family's answer is its own document,
// so two parents answering at the same moment never overwrite each other.
const pKey = (id: string) => `party:${id}`;
const aPrefix = (id: string) => `partyans:${id}:`;
const aKey = (id: string, guestId: string) => `${aPrefix(id)}${guestId}`;
const qPrefix = (id: string) => `partyq:${id}:`;
const qKey = (id: string, qid: string) => `${qPrefix(id)}${qid}`;
const dayKey = (day: string) => `partynew:${day}`;
const imgKey = (id: string) => `partyimg:${id}`;

const hash = (key: string) => createHash('sha256').update(key).digest('hex');
/** True when `key` is this party's private host key. */
export function hostKeyMatches(p: Party, key: string | undefined): boolean {
  if (!key || !p.hostKeyHash) return false;
  const a = Buffer.from(hash(key), 'hex'), b = Buffer.from(p.hostKeyHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

type Stored = Omit<Party, 'guests'> & { invited: { id: string; child: string }[] };

const deleteDays = () => Number(siteConfig().parties?.delete_days_after_party ?? 14);
const blank = (id: string, child: string): Guest => ({ id, child, status: 'pending', siblings: [], adults: 0 });

async function load(id: string): Promise<Stored | null> {
  if (!/^[\w-]{8,40}$/.test(id)) return null;
  return store().get<Stored>(pKey(id));
}

async function answers(id: string): Promise<Guest[]> {
  const keys = await store().list(aPrefix(id));
  const out = await Promise.all(keys.map((k) => store().get<Guest>(k)));
  return out.filter((g): g is Guest => !!g);
}

/** The party with every answer merged in, or null when missing or past its deletion date (then it is deleted). */
export async function getParty(id: string, now: string): Promise<Party | null> {
  const s = await load(id);
  if (!s) return null;
  const { invited, ...rest } = s;
  const p: Party = { ...rest, guests: [] };
  if (partyExpired(p, now, deleteDays())) { await deleteParty(id); return null; }
  const given = new Map((await answers(id)).map((g) => [g.id, g]));
  p.guests = invited.map((g) => ({ ...(given.get(g.id) ?? blank(g.id, g.child)), child: g.child }));
  for (const g of given.values()) if (g.addedByGuest && !invited.some((i) => i.id === g.id)) p.guests.push(g);
  return p;
}

/** Saves what the host controls (details, menu, invited list). Answers are untouched. */
export async function saveParty(p: Party): Promise<void> {
  const { guests, ...rest } = p;
  const invited = guests.filter((g) => !g.addedByGuest).map((g) => ({ id: g.id, child: g.child }));
  await store().set(pKey(p.id), { ...rest, invited } satisfies Stored);
}

/** Changes what the host controls, from the document as it is now: two host phones saving at once both count. */
async function editParty(id: string, change: (s: Stored) => Partial<Stored>): Promise<void> {
  await store().update<Stored>(pKey(id), (s) => (s ? { ...s, ...change(s) } : null)); // null: deleted meanwhile, do not bring it back
}

type PartyInput = Omit<Party, 'id' | 'guests' | 'createdAt' | 'hostKeyHash' | 'updates' | 'changes'>;

export async function createParty(input: PartyInput, now: string): Promise<Party> {
  const p: Party = { ...input, id: newToken(12), guests: [], createdAt: now };
  await saveParty(p);
  return p;
}

/**
 * A party made by any parent (no account): returns the private host key, shown once as a link.
 * Only its hash is stored. Null when today's limit of new parties (config) is reached.
 */
export async function createHostedParty(input: PartyInput, guests: string[], now: string): Promise<{ party: Party; hostKey: string } | null> {
  const limit = Number(siteConfig().parties?.max_new_per_day ?? 200);
  const day = now.slice(0, 10);
  if (limit <= 0 || (await store().update<number>(dayKey(day), (made) => ((made ?? 0) >= limit ? null : (made ?? 0) + 1))) === null) return null;
  const hostKey = newToken(18);
  const p: Party = { ...input, id: newToken(12), createdAt: now, hostKeyHash: hash(hostKey), guests: guests.slice(0, MAX_GUESTS).map(newGuest) };
  await saveParty(p);
  return { party: p, hostKey };
}

/** The host edits details: date/time/place changes are remembered so guests who answered are told. */
export async function updateDetails(p: Party, next: PartyInput, now: string): Promise<void> {
  await editParty(p.id, (s) => ({ ...next, changes: [...(s.changes ?? []), ...detailChanges(s, { ...s, ...next }, now, Date.now())].slice(-20) }));
}

export async function postUpdate(p: Party, text: string, now: string): Promise<void> {
  const u = { id: newToken(6), at: now, text };
  await editParty(p.id, (s) => ({ updates: [u, ...(s.updates ?? [])].slice(0, MAX_UPDATES) }));
}
export async function deleteUpdate(p: Party, uid: string): Promise<void> {
  await editParty(p.id, (s) => ({ updates: (s.updates ?? []).filter((u) => u.id !== uid) }));
}

/** Adds invited children (names already on the list are skipped, up to the limit). */
export async function addGuests(p: Party, names: string[]): Promise<void> {
  const byGuests = p.guests.filter((g) => g.addedByGuest).map((g) => g.child.toLowerCase());
  const fresh = names.map(newGuest);
  await editParty(p.id, (s) => {
    const invited = [...s.invited], have = new Set([...invited.map((g) => g.child.toLowerCase()), ...byGuests]);
    for (const { id, child } of fresh) {
      if (invited.length + byGuests.length >= MAX_GUESTS || have.has(child.toLowerCase())) continue;
      have.add(child.toLowerCase());
      invited.push({ id, child });
    }
    return { invited };
  });
}
export async function removeGuest(p: Party, guestId: string): Promise<void> {
  await store().del(aKey(p.id, guestId));
  await editParty(p.id, (s) => ({ invited: s.invited.filter((g) => g.id !== guestId) }));
}

/** Stores a cleaned picture (see lib/image-clean) as the invitation image; a new id makes old links stop working. */
export async function setPartyImage(p: Party, bytes: Uint8Array, type: string): Promise<void> {
  await store().setBytes(imgKey(p.id), bytes);
  const image = { id: newToken(8), type };
  await editParty(p.id, () => ({ image }));
}
export async function removePartyImage(p: Party): Promise<void> {
  await store().del(imgKey(p.id));
  await editParty(p.id, () => ({ image: undefined }));
}
export async function partyImage(p: Party, imageId: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  if (!p.image || p.image.id !== imageId) return null;
  const bytes = await store().getBytes(imgKey(p.id));
  return bytes ? { bytes, type: p.image.type } : null;
}

export async function questions(id: string): Promise<Question[]> {
  const keys = await store().list(qPrefix(id));
  const out = await Promise.all(keys.map((k) => store().get<Question>(k)));
  return out.filter((q): q is Question => !!q).sort((a, b) => a.at.localeCompare(b.at));
}
/** A family asks the host. Each question is its own document, like answers. False when the party has too many. */
export async function ask(p: Party, text: string, name: string | undefined, now: string): Promise<boolean> {
  if ((await store().list(qPrefix(p.id))).length >= MAX_QUESTIONS) return false;
  const q: Question = { id: newToken(6), at: now, text, name };
  await store().set(qKey(p.id, q.id), q);
  return true;
}
export async function answerQuestion(partyId: string, qid: string, answer: string, now: string): Promise<void> {
  const q = await store().get<Question>(qKey(partyId, qid));
  if (q) await store().set(qKey(partyId, qid), { ...q, answer, answeredAt: now });
}
export async function deleteQuestion(partyId: string, qid: string) { await store().del(qKey(partyId, qid)); }

export const newGuest = (child: string): Guest => blank(newToken(6), child);

/**
 * Writes one family's answer, computed from the answer stored at that moment.
 * `guestId` null = a child who was not on the host's list.
 */
async function writeAnswer(p: Party, guestId: string | null, newChild: string | null, now: string, change: (stored: Guest | undefined) => Answer | null): Promise<Guest | null> {
  let g: Guest | undefined;
  if (guestId) g = p.guests.find((x) => x.id === guestId);
  else if (newChild) {
    // Same name again (a second phone in the family) updates that child instead of adding a duplicate.
    g = p.guests.find((x) => x.child.toLowerCase() === newChild.toLowerCase());
    if (!g) {
      if (p.guests.length >= MAX_GUESTS) return null;
      g = { ...newGuest(newChild), addedByGuest: true };
    }
  }
  if (!g) return null;
  const { id, child, addedByGuest } = g;
  // `answeredMs` only grows, so it tells two answers for the same child apart (see lib/party-host guest cookie).
  return store().update<Guest>(aKey(p.id, id), (cur) => {
    const value = change(cur ?? undefined);
    return value && { ...applyAnswer({ ...(cur ?? { ...blank(id, child), ...(addedByGuest && { addedByGuest }) }), child }, value, now), answeredMs: Math.max(Date.now(), (cur?.answeredMs ?? 0) + 1) };
  });
}

/** Records an answer that replaces the earlier one completely. */
export const answer = (p: Party, guestId: string | null, newChild: string | null, a: Answer, now: string) => writeAnswer(p, guestId, newChild, now, () => a);

/** An answer sent from a phone, joined with what is stored at that moment (see mergeAnswer for the rules). */
export async function answerFrom(p: Party, guestId: string | null, newChild: string | null, a: Answer, now: string, sent: (stored: Guest | undefined) => Sent): Promise<{ guest: Guest; note: Merged['note'] } | 'many' | null> {
  let result: Merged | 'many' | null = null;
  const guest = await writeAnswer(p, guestId, newChild, now, (cur) => {
    result = mergeAnswer(a, cur, sent(cur), siteConfig().parties?.max_notes_per_child ?? 100);
    return result === 'many' ? null : result.value;
  });
  const r = result as Merged | 'many' | null;
  if (r === 'many') return 'many';
  return guest && r ? { guest, note: r.note } : null;
}

export async function deleteParty(id: string) {
  for (const k of [...await store().list(aPrefix(id)), ...await store().list(qPrefix(id))]) await store().del(k);
  await store().del(imgKey(id));
  await store().del(pKey(id));
}

/** Deletes the party (with answers, questions and picture) when it is past its deletion date. */
export async function purgePartyIfExpired(id: string, now: string): Promise<boolean> {
  const s = await store().get<Stored>(pKey(id));
  if (!s || !partyExpired({ ...s, guests: [] }, now, deleteDays())) return false;
  await deleteParty(id);
  return true;
}
export const partyExists = async (id: string) => !!(await store().get<Stored>(pKey(id)));

export async function listParties(now: string): Promise<Party[]> {
  const ids = (await store().list('party:')).map((k) => k.slice('party:'.length));
  const all = await Promise.all(ids.map((id) => getParty(id, now)));
  return all.filter((p): p is Party => !!p).sort((a, b) => a.start.localeCompare(b.start));
}
