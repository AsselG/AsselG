import type { Party } from './party';

export interface Counts { yes: number; no: number; pending: number; kids: number; adults: number }

/** yes/no/pending count invited children; kids = every child coming, siblings included. */
export function counts(p: Pick<Party, 'guests'>): Counts {
  const c: Counts = { yes: 0, no: 0, pending: 0, kids: 0, adults: 0 };
  for (const g of p.guests) {
    c[g.status] += 1;
    if (g.status === 'yes') { c.kids += 1 + g.siblings.length; c.adults += g.adults; }
  }
  return c;
}

/** How many of each food, in menu order, siblings included. Choices no longer on the menu are listed last. */
export function foodTotals(p: Pick<Party, 'guests' | 'menu'>): { food: string; n: number }[] {
  const n = new Map<string, number>(p.menu.map((m) => [m, 0]));
  for (const g of p.guests) {
    if (g.status !== 'yes') continue;
    for (const f of [g.food, ...g.siblings.map((s) => s.food)]) if (f) n.set(f, (n.get(f) ?? 0) + 1);
  }
  return [...n.entries()].map(([food, k]) => ({ food, n: k }));
}
