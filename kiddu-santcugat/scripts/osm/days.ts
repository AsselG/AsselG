// What a day of changes means for the places we know.
import { boxOf, followed, keyOf, kindOf, MOVED, nowKey, ourTags, within, type Copy, type Element, type Near, type Point, type Tags } from './copy';
import type { Day } from './change-file';

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / 86_400_000);

/**
 * The copy after one more day. The days are given in their order, each read with the copy of the day before: so a place only ever follows
 * an object that still exists at the end of the day, and its removal is seen whenever it comes.
 */
export function applyDay(copy: Copy, day: Day, date: string, watchDays: number): Copy {
  const taken = new Set(copy.elements.map(nowKey)); // the playground next door is not a new drawing of this one
  const drawn = [...day.drawn.values()];
  const elements = copy.elements.flatMap((e): Element[] => {
    const key = nowKey(e), x = day.found.get(key), kind = kindOf(e.tags), { lost, now, before, near, ...bare } = e, old = [key, keyOf(e), ...(before ?? [])];
    const alive = (k: string) => { // a point that was put far away is not this place any more
      const f = day.found.get(k);
      return f?.tags && kindOf(f.tags) === kind && (f.at === undefined || (f.at && within(boxOf(e, MOVED), f.at))) ? f.tags : null;
    };
    // Other drawings of it, as this day leaves them: a group around an old outline, or on the same spot a playground or something with the same name.
    const others = (near ?? []).flatMap((n): Near[] => { const t = alive(n.key); return !day.found.has(n.key) ? [n] : t ? [{ key: n.key, tags: ourTags(t) }] : []; });
    for (const k of old) { const t = k !== key && !others.some((n) => n.key === k) && alive(k); if (t) others.push({ key: k, tags: ourTags(t) }); } // an older drawing was restored
    for (const d of drawn) {
      if (kindOf(d.tags) !== kind || taken.has(d.key) || old.includes(d.key) || others.some((n) => n.key === d.key)) continue;
      const box = boxOf(e), middle = d.at.length ? [0, 1].map((i) => d.at.reduce((sum, p) => sum + p[i], 0) / d.at.length) as Point : undefined;
      const here = d.members.some((m) => old.includes(m)) || (kind === 'playground' && within(box, middle)) || (!!e.tags?.name && d.tags.name === e.tags.name && d.at.some((p) => within(box, p)));
      if (here) others.push({ key: d.key, tags: ourTags(d.tags) });
    }
    const shownBy = (other: string, tags: Tags): Element => {
      const older = [...new Set([...(before ?? []), key])].filter((k) => k !== other && k !== keyOf(e)), rest = others.filter((n) => n.key !== other);
      return { ...bare, ...(other !== keyOf(e) && { now: other }), ...(older.length && { before: older }), ...(rest.length && { near: rest }), tags: ourTags(tags) };
    };
    if (!x && !lost) return [near || others.length ? { ...bare, ...(now && { now }), ...(before && { before }), ...(others.length && { near: others }) } : e];
    // Still there, or restored: itself, or an earlier drawing of it.
    for (const k of old) { const t = alive(k); if (t) return [shownBy(k, t)]; }
    // Removed, or no longer a park: does another drawing take over?
    const again = others.find((n) => !taken.has(n.key));
    if (again) { taken.add(again.key); return [shownBy(again.key, again.tags)]; }
    const on = lost?.on ?? date;
    return daysBetween(on, date) > watchDays ? [] : [{ ...bare, ...(now && { now }), ...(before && { before }), ...(others.length && { near: others }), lost: { on } }];
  });
  return { ...copy, date, elements };
}

/**
 * All the days, in their order. Four are read side by side; a day that was begun before a new drawing was known is read once more,
 * because the removal of that drawing may be in it. When time is up, or a file cannot be
 * read, it stops after a whole day: `left` days are still to come.
 */
export async function applyDays(copy: Copy, days: number[], last: string, watchDays: number, read: (n: number, copy: Copy) => Promise<Day>, timeIsUp = () => false): Promise<{ next: Copy; changed: number; left: number; error?: Error }> {
  const changed = new Set<string>(), running = new Map<number, { knew: Set<string>; day: Promise<Day> }>();
  const begin = (i: number) => { const day = read(days[i], next); day.catch(() => {}); running.set(i, { knew: new Set(followed(next)), day }); };
  let next = copy;
  for (let i = 0; i < days.length; i++) {
    if (i > 0 && timeIsUp()) return { next, changed: changed.size, left: days.length - i };
    for (let j = i; j < Math.min(i + 4, days.length); j++) if (!running.has(j)) begin(j);
    let day: Day;
    try {
      day = await running.get(i)!.day;
      if (!followed(next).every((k) => running.get(i)!.knew.has(k))) { begin(i); day = await running.get(i)!.day; }
    } catch (e) { return { next, changed: changed.size, left: days.length - i, error: e as Error }; }
    running.delete(i);
    for (const k of day.found.keys()) changed.add(k);
    next = applyDay(next, day, new Date(Date.parse(`${last}T00:00Z`) - (days.length - 1 - i) * 86_400_000).toISOString().slice(0, 10), watchDays);
  }
  return { next, changed: changed.size, left: 0 };
}

/** Which daily files bring a copy of day `from` up to date, by the service's state.txt. */
export function daysToRead(state: string, from: string, today: string): { date: string; files: number[]; first: string } {
  const last = Number(/^sequenceNumber=(\d+)$/m.exec(state)?.[1]), date = /^timestamp=(\d{4}-\d\d-\d\d)T/m.exec(state)?.[1];
  if (!last || !date) throw new Error('unexpected state.txt of the change files');
  if (daysBetween(date, today) > 2) throw new Error(`the newest change file is old: ${date}`);
  const n = daysBetween(from, date);
  if (!(n >= 0)) throw new Error(`the copy (${from}) is newer than the change files (${date})`);
  if (n > 75) throw new Error(`the copy of ${from} is too old for daily changes: make a new copy with scripts/osm_extract.py`);
  return { date, first: from, files: Array.from({ length: n + 1 }, (_, i) => last - n + i) };
}
