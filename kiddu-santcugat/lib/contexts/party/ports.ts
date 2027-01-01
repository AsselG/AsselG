import type { Guest, HostSide } from './domain/party';
import type { Question } from './domain/question';

/**
 * What parties need from a store. Today: adapters/kv.ts.
 * Every `change` is computed from the document as it is at that moment and may run again when somebody else was faster.
 */
export interface PartyRepository {
  byId(id: string): Promise<HostSide | null>;
  ids(): Promise<string[]>;
  save(h: HostSide): Promise<void>;
  /** Two host phones saving at once both count. Nothing happens when the party was deleted meanwhile. */
  change(id: string, change: (h: HostSide) => HostSide): Promise<void>;
  /** The party with its answers, questions and picture. */
  remove(id: string): Promise<void>;
  /** Counts one more new party on this day; false when `limit` is reached. */
  countNew(day: string, limit: number): Promise<boolean>;
}
/** One document per child. */
export interface AnswerRepository {
  all(partyId: string): Promise<Guest[]>;
  /** `change` returns null to write nothing. */
  change(partyId: string, guestId: string, change: (stored: Guest | undefined) => Guest | null): Promise<Guest | null>;
  remove(partyId: string, guestId: string): Promise<void>;
}
export interface QuestionRepository {
  all(partyId: string): Promise<Question[]>;
  count(partyId: string): Promise<number>;
  byId(partyId: string, id: string): Promise<Question | null>;
  save(partyId: string, q: Question): Promise<void>;
  remove(partyId: string, id: string): Promise<void>;
}
export interface PictureRepository {
  save(partyId: string, bytes: Uint8Array): Promise<void>;
  of(partyId: string): Promise<Uint8Array | null>;
  remove(partyId: string): Promise<void>;
}

export interface PartyPorts {
  parties: PartyRepository; answers: AnswerRepository; questions: QuestionRepository; pictures: PictureRepository;
  /** What guest proofs are signed with: random and made by the site itself, never the admin key, which guests could then guess at. null: not made yet. */
  guestSecret: { read(): Promise<string | null>; readOrMake(): Promise<string> };
  /** An unguessable text for links and identifiers. */
  newToken: (bytes?: number) => string;
  /** Wall clock in ms, to order answers against changes. Rules about days use the `now` the caller gives instead. */
  ms: () => number;
  /** Asked each time: config/site.yaml, which tests may change. */
  rules: () => { deleteAfterDays: number; maxNewPerDay: number; maxNotesPerChild: number };
}
