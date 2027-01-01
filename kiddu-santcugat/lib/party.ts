import 'server-only';
/** The party context, connected to the real store, random numbers, clock and config. The rules are in lib/contexts/party (see lib/contexts/README.md). */
import { siteConfig } from './config';
import { kvPartyStore } from './contexts/party/adapters/kv';
import { guestUseCases } from './contexts/party/application/answering';
import { hostUseCases } from './contexts/party/application/hosting';
import { partyUseCases } from './contexts/party/application/parties';
import type { PartyPorts } from './contexts/party/ports';
import { store } from './store';
import { newToken } from './token';

export { hostKeyMatches } from './contexts/party/domain/host-key';

/** How long a party is kept after its day (also stated on the pages). */
export const partyDaysKept = () => Number(siteConfig().parties?.delete_days_after_party ?? 14);

const ports: PartyPorts = {
  ...kvPartyStore(store, () => newToken(32)), newToken, ms: Date.now,
  rules: () => {
    const { max_new_per_day = 200, max_notes_per_child = 100 } = siteConfig().parties ?? {};
    return { deleteAfterDays: partyDaysKept(), maxNewPerDay: Number(max_new_per_day), maxNotesPerChild: max_notes_per_child };
  },
};

export const { getParty, createParty, createHostedParty, listParties, partyImage, deleteParty, partyExists, purgePartyIfExpired } = partyUseCases(ports);
export const { updateDetails, postUpdate, deleteUpdate, addGuests, removeGuest, setPartyImage, removePartyImage, answerQuestion, deleteQuestion } = hostUseCases(ports);
export const { answer, reply, questions, ask, answeredLast, guestProof } = guestUseCases(ports);
