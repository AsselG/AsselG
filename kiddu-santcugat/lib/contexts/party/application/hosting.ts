import { withDetails, withInvited, withoutInvited, withoutUpdate, withUpdate, type Party, type PartyDetails } from '../domain/party';
import type { PartyPorts } from '../ports';

/** What the host does after making the party. */
export function hostUseCases({ parties, answers, questions, pictures, newToken, ms }: PartyPorts) {
  return {
    updateDetails: (p: Party, next: PartyDetails, now: string) => parties.change(p.id, (h) => withDetails(h, next, now, ms())),
    async postUpdate(p: Party, text: string, now: string): Promise<void> {
      const u = { id: newToken(6), at: now, text };
      await parties.change(p.id, (h) => withUpdate(h, u));
    },
    deleteUpdate: (p: Party, id: string) => parties.change(p.id, (h) => withoutUpdate(h, id)),
    async addGuests(p: Party, children: string[]): Promise<void> {
      const added = p.guests.filter((g) => g.addedByGuest).map((g) => g.child), more = children.map((child) => ({ id: newToken(6), child }));
      await parties.change(p.id, (h) => withInvited(h, more, added));
    },
    async removeGuest(p: Party, guestId: string): Promise<void> {
      await answers.remove(p.id, guestId);
      await parties.change(p.id, (h) => withoutInvited(h, guestId));
    },
    /** `bytes`: a cleaned picture (see lib/image-clean). A new id makes old links stop working. */
    async setPartyImage(p: Party, bytes: Uint8Array, type: string): Promise<void> {
      await pictures.save(p.id, bytes);
      const image = { id: newToken(8), type };
      await parties.change(p.id, (h) => ({ ...h, image }));
    },
    async removePartyImage(p: Party): Promise<void> {
      await pictures.remove(p.id);
      await parties.change(p.id, (h) => ({ ...h, image: undefined }));
    },
    async answerQuestion(partyId: string, id: string, answer: string, now: string): Promise<void> {
      const q = await questions.byId(partyId, id);
      if (q) await questions.save(partyId, { ...q, answer, answeredAt: now });
    },
    deleteQuestion: questions.remove,
  };
}
