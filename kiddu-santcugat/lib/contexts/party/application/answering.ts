import { cleanName } from '../../shared/input';
import { checkAnswer, childFor, mergeAnswer, recordAnswer, type Answer, type AnswerError, type Merged } from '../domain/answer';
import { claimedChild, proofFor, provedBy, readProof, type Answered } from '../domain/guest-proof';
import { sameChild, type Guest, type Party } from '../domain/party';
import { MAX_QUESTIONS, oldestFirst, type Question } from '../domain/question';
import type { PartyPorts } from '../ports';

/** A family's answer as the form sent it. */
export interface Reply {
  /** A child of the list, or 'new' with a name. */
  guest: string; newChild: string;
  answer: Answer;
  clearNote: boolean;
  /** The child the form was opened for, and the brothers and sisters it showed. */
  seenFor: string; seenSiblings: string[];
  /** This phone's proof of an earlier answer, if it has one. */
  proof?: string;
}
export type ReplyOutcome =
  | { kind: 'sent'; status: Answer['status']; note: Merged['note']; proof: string }
  /** `childId`: the form can open again for that child. */
  | { kind: 'refused'; why: AnswerError | 'child' | 'many'; childId?: string };

/** What an invited family does: answer, change the answer, ask. */
export function guestUseCases({ answers, questions, guestSecret, newToken, ms, rules }: PartyPorts) {
  /** Writes one family's answer, computed from the answer stored at that moment. `guestId` null = a child who was not on the host's list. */
  async function write(p: Party, guestId: string | null, newChild: string | null, now: string, change: (stored: Guest | undefined) => Answer | null): Promise<Guest | null> {
    const g = childFor(p, guestId, newChild, () => newToken(6));
    return g && answers.change(p.id, g.id, (stored) => {
      const value = change(stored);
      return value && recordAnswer(stored, g, value, now, ms());
    });
  }
  /** Tells for any child of this party whether the phone with this proof gave the latest answer. */
  async function answeredLast(partyId: string, value: string | undefined): Promise<(g: Answered) => boolean> {
    const proof = readProof(value), secret = proof && (await guestSecret.read());
    return proof && secret ? (g) => provedBy(secret, partyId, proof, g) : () => false;
  }
  const guestProof = async (partyId: string, g: Answered) => proofFor(await guestSecret.readOrMake(), partyId, g);

  return {
    answeredLast, guestProof,
    /** Records an answer that replaces the earlier one completely. */
    answer: (p: Party, guestId: string | null, newChild: string | null, a: Answer, now: string) => write(p, guestId, newChild, now, () => a),

    /** An answer sent from a phone, joined with what is stored at that moment (see mergeAnswer for the rules). */
    async reply(p: Party, r: Reply, now: string): Promise<ReplyOutcome> {
      const isNew = r.guest === 'new', newChild = isNew ? cleanName(r.newChild) : null;
      const known = p.guests.find((g) => (isNew ? !!newChild && sameChild(g.child, newChild) : g.id === r.guest));
      if (!known && !newChild) return { kind: 'refused', why: isNew && r.newChild.trim() ? 'name' : 'child' };
      const checked = checkAnswer(p, r.answer);
      if (!checked.ok) return { kind: 'refused', why: checked.error, childId: known?.id };

      const own = await answeredLast(p.id, r.proof);
      let merged: Merged | 'many' | null = null;
      const guest = await write(p, known?.id ?? null, newChild, now, (stored) => {
        const m = mergeAnswer(checked.value, stored, {
          own: !!stored && own(stored), sameChild: !!stored && claimedChild(r.proof) === stored.id, clearNote: r.clearNote,
          seenSiblings: stored && r.seenFor === stored.id ? r.seenSiblings : [], // not when they switched to another child
        }, rules().maxNotesPerChild, ms());
        merged = m;
        return m === 'many' ? null : m.value;
      });
      const m = merged as Merged | 'many' | null;
      if (m === 'many') return { kind: 'refused', why: 'many', childId: known?.id };
      if (!guest || !m) return { kind: 'refused', why: 'child' };
      return { kind: 'sent', status: checked.value.status, note: m.note, proof: await guestProof(p.id, guest) };
    },

    questions: async (partyId: string): Promise<Question[]> => oldestFirst(await questions.all(partyId)),
    /** A family asks the host. False when the party has too many questions. */
    async ask(p: Pick<Party, 'id'>, text: string, name: string | undefined, now: string): Promise<boolean> {
      if ((await questions.count(p.id)) >= MAX_QUESTIONS) return false;
      await questions.save(p.id, { id: newToken(6), at: now, text, name });
      return true;
    },
  };
}
