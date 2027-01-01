import type { Group } from '../domain/class-group';
import type { Profile } from '../domain/family';
import { canViewPlan, planExpired, planRole, planUpcoming, type NewPlan, type Plan, type PlanRole, type Rsvp } from '../domain/plan';
import type { CommunityPorts } from '../ports';

const byStart = (a: Plan, b: Plan) => a.start.localeCompare(b.start);

/** Plans between families: made, answered, seen by who may see them, and deleted when their time is over. */
export function planUseCases({ classes, plans, newToken, rules }: CommunityPorts) {
  const expired = (p: { start: string }, now: string) => planExpired(p, now, rules().deletePlanAfterDays);

  async function addRsvp(plan: Plan, firstName: string, status: Rsvp['status'], profileId: string | undefined, now: string): Promise<boolean> {
    if (await plans.changeAnswer(plan.id, { profileId, firstName }, status, now)) return true;
    if ((await plans.countAnswers(plan.id)) >= rules().maxAnswersPerPlan) return false;
    await plans.addAnswer(plan.id, { id: newToken(6), firstName, status, profileId, at: now });
    return true;
  }
  /** Loads a plan; plans past the retention period are deleted on first access. */
  async function getPlan(id: string, now: string): Promise<Plan | null> {
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(id)) return null;
    const plan = await plans.byId(id);
    if (!plan || !expired(plan, now)) return plan;
    await plans.remove(id);
    return null;
  }
  async function livePlans(now: string): Promise<Plan[]> {
    const out: Plan[] = [];
    for (const id of await plans.ids()) {
      const p = await getPlan(id, now);
      if (p) out.push(p);
    }
    return out;
  }

  return {
    addRsvp, getPlan,
    /** The organiser is the first who goes. */
    async createPlan(p: NewPlan, now: string): Promise<Plan> {
      const plan: Plan = {
        id: newToken(), organiserToken: newToken(), organiserName: p.organiserName, organiserProfileId: p.organiserProfileId,
        title: p.title, itemId: p.itemId, address: p.address, groupId: p.groupId, audience: p.audience, invited: p.invited,
        start: p.start, note: p.note, createdAt: now, cancelled: false, rsvps: [],
      };
      await plans.save(plan);
      await addRsvp(plan, p.organiserName, 'going', p.organiserProfileId, now);
      return (await plans.byId(plan.id))!;
    },
    cancelPlan: (plan: Plan) => plans.save({ ...plan, cancelled: true }),
    planExists: async (id: string) => !!(await plans.details(id)),
    /** Deletes the plan when it is past its deletion date (config plans.delete_days_after_plan). */
    async purgePlanIfExpired(id: string, now: string): Promise<boolean> {
      const plan = await plans.details(id);
      if (!plan || !expired(plan, now)) return false;
      await plans.remove(id);
      return true;
    },
    async upcomingGroupPlans(groupId: string, now: string): Promise<Plan[]> {
      return (await livePlans(now)).filter((p) => p.groupId === groupId && planUpcoming(p, now)).sort(byStart);
    },
    /** Plans this family may see and that are still ahead: organised, invited to, or from one of their classes. */
    async plansForProfile(p: Profile, now: string): Promise<{ plan: Plan; role: PlanRole }[]> {
      const groups = new Map<string, Group | null>();
      const out: { plan: Plan; role: PlanRole }[] = [];
      for (const plan of await livePlans(now)) {
        if (!planUpcoming(plan, now) || (plan.audience === 'link' && plan.organiserProfileId !== p.id)) continue;
        if (plan.groupId && !groups.has(plan.groupId)) groups.set(plan.groupId, await classes.byId(plan.groupId));
        const group = plan.groupId ? groups.get(plan.groupId) ?? null : null;
        if (canViewPlan(plan, p, group, false)) out.push({ plan, role: planRole(plan, p) });
      }
      return out.sort((a, b) => byStart(a.plan, b.plan));
    },
  };
}
