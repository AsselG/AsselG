import { findCasal, friendsFull, hasAsked, mayRequest, withoutCasal, type CasalChoice, type Profile, type ProfileInput } from '../domain/family';
import type { CommunityPorts } from '../ports';

/** What a family does with its own profile, its connections and its casal plan. The profile given is kept up to date with the store. */
export function familyUseCases({ families, newToken, timestamp, rules }: CommunityPorts) {
  /** Always on both sides. */
  async function connectFamilies(a: Profile, b: Profile): Promise<'ok' | 'limit' | 'self'> {
    if (a.id === b.id) return 'self';
    if (friendsFull(a, b, rules().maxFriends)) return 'limit';
    for (const [x, y] of [[a, b], [b, a]] as const) {
      if (!x.friendIds.includes(y.id)) { await families.addFriend(x.id, y.id, timestamp()); x.friendIds.push(y.id); }
      await families.removeRequest(x.id, y.id);
      x.requestIds = x.requestIds.filter((id) => id !== y.id);
    }
    return 'ok';
  }
  return {
    async createProfile(input: ProfileInput, now: string): Promise<Profile> {
      const p: Profile = {
        id: newToken(10), secret: newToken(16), ...input, inviteToken: newToken(), recoveryToken: newToken(),
        groupIds: [], friendIds: [], requestIds: [], casals: [], shareCasals: rules().shareCasalsByDefault, createdAt: now,
      };
      await families.add(p);
      return p;
    },
    saveProfile: families.save,
    profileById: families.byId,
    profileByInvite: families.byInvite,
    profileByRecovery: families.byRecovery,
    async rotateRecovery(p: Profile) {
      const old = p.recoveryToken;
      p.recoveryToken = newToken();
      await families.replaceRecovery(p, old);
    },

    // ---------- connections: always on both sides ----------
    connectFamilies,
    /** 'not-asked': that family sent no request, so there is nothing to accept. */
    acceptRequest: async (me: Profile, from: Profile) => (hasAsked(me, from) ? connectFamilies(me, from) : 'not-asked' as const),
    async disconnectFamilies(a: Profile, b: Profile) {
      for (const [x, y] of [[a, b], [b, a]] as const) {
        await families.removeFriend(x.id, y.id);
        await families.removeRequest(x.id, y.id);
        x.friendIds = x.friendIds.filter((id) => id !== y.id);
        x.requestIds = x.requestIds.filter((id) => id !== y.id);
      }
    },
    /** false: these two families may not connect by request (domain/family.ts mayRequest). */
    async requestConnection(from: Profile, to: Profile): Promise<boolean> {
      if (!mayRequest(from, to)) return false;
      if (!to.requestIds.includes(from.id)) { await families.addRequest(to.id, from.id, timestamp()); to.requestIds.push(from.id); }
      return true;
    },
    async declineRequest(me: Profile, fromId: string) {
      await families.removeRequest(me.id, fromId);
      me.requestIds = me.requestIds.filter((id) => id !== fromId);
    },

    // ---------- casal plan ----------
    async addCasal(p: Profile, casalId: string, turn: string, now: string) {
      if (findCasal(p, casalId, turn)) return;
      p.casals.push({ casalId, turn, status: 'interested', at: now });
      await families.save(p);
    },
    async setCasalStatus(p: Profile, casalId: string, turn: string, status: CasalChoice['status']) {
      const c = findCasal(p, casalId, turn);
      if (c) { c.status = status; await families.save(p); }
    },
    async removeCasal(p: Profile, casalId: string, turn: string) {
      p.casals = withoutCasal(p, casalId, turn);
      await families.save(p);
    },
  };
}
