const point = (c: { lat: number; lng: number }) => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`;

/** Zoomed out, events in one square are one pin with a number: spread out they would sit a kilometre from the square. */
export const SPREAD_FROM_ZOOM = 16;
export function atOnePoint<T extends { lat: number; lng: number }>(cards: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const c of cards) groups.set(point(c), [...(groups.get(point(c)) ?? []), c]);
  return [...groups.values()];
}

/** A thumb needs 44 pixels: a number pin takes in the pins it would cover. Single pins stay single. `at`: the place on the screen, in pixels. */
export function pinGroups<T extends { lat: number; lng: number }>(cards: T[], at: (c: T) => [number, number]): T[][] {
  const groups = atOnePoint(cards), out: T[][] = [], taken = new Set<T[]>();
  for (const g of groups.filter((x) => x.length > 1).sort((a, b) => b.length - a.length)) {
    if (taken.has(g)) continue;
    const [x, y] = at(g[0]), near = groups.filter((o) => !taken.has(o) && (o === g || Math.hypot(at(o[0])[0] - x, at(o[0])[1] - y) < 44));
    near.forEach((o) => taken.add(o));
    out.push([...g, ...near.filter((o) => o !== g).flat()]);
  }
  return [...out, ...groups.filter((g) => !taken.has(g))];
}

/** Several events in one square share a point: they open like a flower, so every pin can be seen and tapped. */
export function spread(cards: { id: string; lat: number; lng: number }[]): Map<string, [number, number]> {
  const seen = new Map<string, number>(), out = new Map<string, [number, number]>();
  for (const c of cards) {
    const key = point(c), n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    const angle = n * 2.4, r = n ? 13 * Math.sqrt(n) + 6 : 0; // sunflower spiral, in pixels
    out.set(c.id, [Math.round(r * Math.cos(angle)), Math.round(r * Math.sin(angle))]);
  }
  return out;
}
