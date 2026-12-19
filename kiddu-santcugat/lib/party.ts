import 'server-only';
import { store } from './store';
import { siteConfig } from './config';
import { newToken } from './social';
import { applyAnswer, MAX_GUESTS, partyExpired, type Answer, type Guest, type Party } from './party-logic';

// The party document holds what the host writes; each family's answer is its own document,
// so two parents answering at the same moment never overwrite each other.
const pKey = (id: string) => `party:${id}`;
const aPrefix = (id: string) => `partyans:${id}:`;
const aKey = (id: string, guestId: string) => `${aPrefix(id)}${guestId}`;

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

export async function createParty(input: Omit<Party, 'id' | 'guests' | 'createdAt'>, now: string): Promise<Party> {
  const p: Party = { ...input, id: newToken(12), guests: [], createdAt: now };
  await saveParty(p);
  return p;
}

export const newGuest = (child: string): Guest => blank(newToken(6), child);

/** Records a family's answer. `guestId` null = a child who was not on the host's list. */
export async function answer(p: Party, guestId: string | null, newChild: string | null, a: Answer, now: string): Promise<Guest | null> {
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
  const next = applyAnswer(g, a, now);
  await store().set(aKey(p.id, g.id), next);
  return next;
}

export async function clearAnswer(partyId: string, guestId: string) { await store().del(aKey(partyId, guestId)); }

export async function deleteParty(id: string) {
  for (const k of await store().list(aPrefix(id))) await store().del(k);
  await store().del(pKey(id));
}

export async function listParties(now: string): Promise<Party[]> {
  const ids = (await store().list('party:')).map((k) => k.slice('party:'.length));
  const all = await Promise.all(ids.map((id) => getParty(id, now)));
  return all.filter((p): p is Party => !!p).sort((a, b) => a.start.localeCompare(b.start));
}
