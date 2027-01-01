import { hashHostKey } from '../domain/host-key';
import { MAX_GUESTS, partyExpired, withAnswers, type Invited, type Party, type PartyDetails } from '../domain/party';
import type { PartyPorts } from '../ports';

/** Making, finding and deleting a party. */
export function partyUseCases({ parties, answers, pictures, newToken, rules }: PartyPorts) {
  const invitedFrom = (children: string[]): Invited[] => children.slice(0, MAX_GUESTS).map((child) => ({ id: newToken(6), child }));

  /** The party with every answer merged in, or null when missing or past its deletion date (then it is deleted). */
  async function getParty(id: string, now: string): Promise<Party | null> {
    const h = /^[\w-]{8,40}$/.test(id) ? await parties.byId(id) : null;
    if (!h) return null;
    if (partyExpired(h, now, rules().deleteAfterDays)) { await parties.remove(id); return null; }
    return withAnswers(h, await answers.all(id));
  }
  return {
    getParty,
    /** An editor makes a party: it has no host key. */
    async createParty(input: PartyDetails, now: string, children: string[] = []): Promise<Party> {
      const h = { ...input, id: newToken(12), createdAt: now, invited: invitedFrom(children) };
      await parties.save(h);
      return withAnswers(h, []);
    },
    /** Any parent makes a party (no account). The private host key is given back once, for a link. Null when today's limit of new parties is reached. */
    async createHostedParty(input: PartyDetails, children: string[], now: string): Promise<{ party: Party; hostKey: string } | null> {
      if (!(await parties.countNew(now.slice(0, 10), rules().maxNewPerDay))) return null;
      const hostKey = newToken(18);
      const h = { ...input, id: newToken(12), createdAt: now, hostKeyHash: hashHostKey(hostKey), invited: invitedFrom(children) };
      await parties.save(h);
      return { party: withAnswers(h, []), hostKey };
    },
    async listParties(now: string): Promise<Party[]> {
      const all = await Promise.all((await parties.ids()).map((id) => getParty(id, now)));
      return all.filter((p): p is Party => !!p).sort((a, b) => a.start.localeCompare(b.start));
    },
    /** null also for the address of an earlier picture. */
    async partyImage(p: Party, imageId: string): Promise<{ bytes: Uint8Array; type: string } | null> {
      if (!p.image || p.image.id !== imageId) return null;
      const bytes = await pictures.of(p.id);
      return bytes ? { bytes, type: p.image.type } : null;
    },
    deleteParty: parties.remove,
    partyExists: async (id: string) => !!(await parties.byId(id)),
    /** Deletes the party (with answers, questions and picture) when it is past its deletion date. */
    async purgePartyIfExpired(id: string, now: string): Promise<boolean> {
      const h = await parties.byId(id);
      if (!h || !partyExpired(h, now, rules().deleteAfterDays)) return false;
      await parties.remove(id);
      return true;
    },
  };
}
