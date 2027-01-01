import type { Group } from '../domain/class-group';
import type { Profile } from '../domain/family';
import type { CommunityPorts } from '../ports';

/** Class groups, and what has to disappear when a family leaves one or leaves Kiddu. */
export function classUseCases({ families, classes, plans, newToken }: CommunityPorts) {
  /** Removes the family from one group and from every answer in that group's plans. */
  async function leaveGroup(g: Group, p: Profile): Promise<void> {
    await classes.removeMember(g.id, p.id);
    p.groupIds = p.groupIds.filter((id) => id !== g.id);
    await families.save(p);
    for (const plan of (await plans.allDetails()).filter((x) => x.groupId === g.id)) {
      await plans.removeAnswerOf(plan.id, p.id);
      if (plan.organiserProfileId === p.id) await plans.save({ ...plan, organiserName: '', organiserProfileId: undefined });
    }
  }
  return {
    leaveGroup,
    async createGroup(name: string, now: string): Promise<Group> {
      const g: Group = { id: newToken(12), name, inviteToken: newToken(), createdAt: now, members: [] };
      await classes.add(g);
      return g;
    },
    groupById: classes.byId,
    groupByInvite: classes.byInvite,
    async joinGroup(g: Group, p: Profile, now: string) {
      await classes.addMember(g.id, p.id, now);
      if (!p.groupIds.includes(g.id)) { p.groupIds.push(g.id); await families.save(p); }
    },
    /** Erases the family: profile, class membership, connections, answers, and the plans it organised. */
    async deleteFamily(p: Profile): Promise<void> {
      // Plans it organised go first: leaving a class would otherwise blank the organiser and keep the plan.
      for (const plan of await plans.allDetails()) {
        if (plan.organiserProfileId === p.id) await plans.remove(plan.id);
        else await plans.removeAnswerOf(plan.id, p.id);
      }
      for (const id of [...p.groupIds]) { const g = await classes.byId(id); if (g) await leaveGroup(g, p); }
      await families.remove(p);
    },
  };
}
