const point = (c: { lat: number; lng: number }) => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`;

/** Zoomed out, events in one square are one pin with a number: spread out they would sit a kilometre from the square. */
export const SPREAD_FROM_ZOOM = 16;
export function atOnePoint<T extends { lat: number; lng: number }>(cards: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const c of cards) groups.set(point(c), [...(groups.get(point(c)) ?? []), c]);
  return [...groups.values()];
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
