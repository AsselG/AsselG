import type { KV } from '../../../store';
import type { Guest, HostSide } from '../domain/party';
import type { Question } from '../domain/question';
import type { PartyPorts } from '../ports';

/** What the keys start with, also for the daily deletion (lib/cleanup.ts). Real invitations are stored under them: see tests/unit/live-party.test.ts. */
export const PARTY_KEYS = { party: 'party:', answer: 'partyans:', question: 'partyq:', picture: 'partyimg:', newOnDay: 'partynew:' } as const;
const key = {
  party: (id: string) => `${PARTY_KEYS.party}${id}`, picture: (id: string) => `${PARTY_KEYS.picture}${id}`, newOnDay: (day: string) => `${PARTY_KEYS.newOnDay}${day}`,
  answers: (id: string) => `${PARTY_KEYS.answer}${id}:`, answer: (id: string, guestId: string) => `${PARTY_KEYS.answer}${id}:${guestId}`,
  questions: (id: string) => `${PARTY_KEYS.question}${id}:`, question: (id: string, qid: string) => `${PARTY_KEYS.question}${id}:${qid}`,
  guestSecret: 'secret:guest',
};

/** Parties as documents in the key-value store. `kv` is asked each time: the store is chosen on first use. */
export function kvPartyStore(kv: () => KV, newSecret: () => string): Pick<PartyPorts, 'parties' | 'answers' | 'questions' | 'pictures' | 'guestSecret'> {
  const all = async <T>(prefix: string) => (await Promise.all((await kv().list(prefix)).map((k) => kv().get<T>(k)))).filter((x) => !!x) as T[];
  let secret: string | null = null; // it never changes, so it is read once
  const read = async () => (secret ??= await kv().get<string>(key.guestSecret));
  return {
    parties: {
      byId: (id) => kv().get<HostSide>(key.party(id)),
      ids: async () => (await kv().list(PARTY_KEYS.party)).map((k) => k.slice(PARTY_KEYS.party.length)),
      save: (h) => kv().set(key.party(h.id), h),
      async change(id, change) { await kv().update<HostSide>(key.party(id), (h) => h && change(h)); }, // null: deleted meanwhile, do not bring it back
      async remove(id) {
        for (const k of [...await kv().list(key.answers(id)), ...await kv().list(key.questions(id))]) await kv().del(k);
        await kv().del(key.picture(id));
        await kv().del(key.party(id));
      },
      countNew: async (day, limit) => limit > 0 && (await kv().update<number>(key.newOnDay(day), (made) => ((made ?? 0) >= limit ? null : (made ?? 0) + 1))) !== null,
    },
    answers: {
      all: (partyId) => all<Guest>(key.answers(partyId)),
      change: (partyId, guestId, change) => kv().update<Guest>(key.answer(partyId, guestId), (g) => change(g ?? undefined)),
      remove: (partyId, guestId) => kv().del(key.answer(partyId, guestId)),
    },
    questions: {
      all: (partyId) => all<Question>(key.questions(partyId)),
      count: async (partyId) => (await kv().list(key.questions(partyId))).length,
      byId: (partyId, id) => kv().get<Question>(key.question(partyId, id)),
      save: (partyId, q) => kv().set(key.question(partyId, q.id), q),
      remove: (partyId, id) => kv().del(key.question(partyId, id)),
    },
    pictures: {
      save: (partyId, bytes) => kv().setBytes(key.picture(partyId), bytes),
      of: (partyId) => kv().getBytes(key.picture(partyId)),
      remove: (partyId) => kv().del(key.picture(partyId)),
    },
    guestSecret: {
      read,
      readOrMake: async () => (await read()) ?? (secret = (await kv().update<string>(key.guestSecret, (s) => s ?? newSecret()))!),
    },
  };
}
