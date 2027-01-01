/** The rules about families, classes and plans, safe for the browser too. They live in lib/contexts/community/domain. */
export { cleanName, cleanText, pickAllowed } from './contexts/shared/input';
export { matchesAge, parseAges, type CasalChoice, type Profile } from './contexts/community/domain/family';
export type { Group, GroupMember } from './contexts/community/domain/class-group';
export { canViewPlan, goingCount, planExpired, planRole, planUpcoming, validStart, type Audience, type Plan, type PlanRole, type Rsvp } from './contexts/community/domain/plan';
