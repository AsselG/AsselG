import { changedSince, type ChangeWhat, type Guest, type Party } from './party';

/** What the public guest list shows about a child anyway, so the form may be filled in with it for anyone. */
export type PublicAnswer = Pick<Guest, 'id' | 'status' | 'food' | 'siblings'>;
export interface ReplyForm {
  /** The child the form is opened for. */
  child?: { id: string; child: string };
  shown?: PublicAnswer;
  /** This phone gave the latest answer for that child: it may ask to remove earlier notes. */
  own: boolean;
  /** What the host changed after this phone answered. */
  changed: ChangeWhat[];
}

/**
 * How the answer form opens on this phone. NEVER with the note, the parent's name or the number of adults: anyone with the link gets a
 * valid cookie for any child just by answering for it, so only the host page shows those.
 * `picked`: the child in the address; `claimed`: the child in this phone's cookie, not proved (also cookies from before signing).
 */
export function replyForm(p: Party, picked: string | undefined, claimed: string | undefined, answeredLast: (g: Guest) => boolean): ReplyForm {
  const g = p.guests.find((x) => x.id === (picked ?? claimed));
  return {
    child: g && { id: g.id, child: g.child },
    shown: g && g.status !== 'pending' ? { id: g.id, status: g.status, food: g.food, siblings: g.siblings } : undefined,
    own: !!g && answeredLast(g),
    changed: changedSince(p, p.guests.find((x) => x.id === claimed)?.answeredMs),
  };
}
