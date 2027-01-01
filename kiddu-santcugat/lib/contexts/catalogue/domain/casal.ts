import { daysBetween } from '../../../time';
import type { Casal, CasalTurn } from '../../../types';

export const publishedCasals = (casals: Casal[]) => casals.filter((c) => c.status === 'published');

/** Every distinct week offered by any casal, in date order. */
export function casalWeeks(casals: Casal[]): CasalTurn[] {
  const map = new Map<string, string>();
  for (const c of casals) for (const t of c.turns) map.set(t.start, t.end);
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([start, end]) => ({ start, end }));
}

/** The casals for a child of this age, in the week that starts on this day. */
export const casalsFor = (casals: Casal[], f: { age?: number; week?: string }) =>
  casals.filter((c) => (f.age == null || (f.age >= c.ageMin && f.age <= c.ageMax)) && (!f.week || c.turns.some((t) => t.start === f.week)));

/** A week of a published casal, when it exists. */
export function offeredTurn(casals: Casal[], casalId: string, start: string): { casal: Casal; turn: CasalTurn } | null {
  const casal = publishedCasals(casals).find((c) => c.id === casalId), turn = casal?.turns.find((t) => t.start === start);
  return casal && turn ? { casal, turn } : null;
}

/** Where a casal's registration stands. */
export function registration(c: Pick<Casal, 'registrationOpens' | 'registrationDeadline'>, today: string): { state: 'future'; inDays: number } | { state: 'open' } | { state: 'closed' } {
  const inDays = daysBetween(today, c.registrationOpens);
  if (inDays > 0) return { state: 'future', inDays };
  return { state: daysBetween(today, c.registrationDeadline) >= 0 ? 'open' : 'closed' };
}
