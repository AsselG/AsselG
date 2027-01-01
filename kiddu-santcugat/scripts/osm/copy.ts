// Our copy of the places on the map, and what can be said about a place without reading anything.
import { createHash } from 'node:crypto';

export type Tags = Record<string, string>;
export interface Near { key: string; tags: Tags }
export type Point = [number, number];
/**
 * A place on the map. It keeps its own number (type, id) for good, so an editor's decision stays.
 * now: the object that shows it today, when somebody drew it again; before: the ones that did earlier (an edit can be taken back).
 * near: other drawings that may take over when this one is removed.
 * lost: no longer on the map since that day. It is not shown, but watched for some months in case it is restored or drawn again.
 * moved: a new copy has it far from where the site shows it. It is not shown until the site has read the places once without it; then it comes
 * back as a place the editor has to look at: the review page shows the old and the new position.
 * spot: where the site shows it, when newer copies have it a little further.
 */
export interface Element { type: 'node' | 'way' | 'relation'; id: number; now?: string; before?: string[]; near?: Near[]; lost?: { on: string }; moved?: true; spot?: Point; tags?: Record<string, string>; [k: string]: unknown }
/** from: the date of the checked-in copy this one was made from, and a mark of its content. partial: not all days are read, so the site did not get it. */
export interface Copy { credit: string; date: string; area: string; from?: string; partial?: true; elements: Element[] }

/** What pipeline/osm.ts reads. Nothing about the people who draw the map is kept. */
const KEEP = ['name', 'leisure', 'place', 'amenity', 'tourism', 'access', 'opening_hours', 'min_age', 'max_age', 'fee', 'toilets', 'wheelchair', 'addr:street', 'addr:housenumber'];
/** Only what the site needs. */
export const ourTags = (t: Tags) => Object.fromEntries(KEEP.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));

const GREEN = ['park', 'garden', 'recreation_ground'];
/** What kind of place it is. A park may become a square, but not a playground. */
export const kindOf = (t: Tags | null | undefined) => (!t ? undefined : t.leisure === 'playground' ? 'playground' : GREEN.includes(t.leisure) || t.place === 'square' ? 'green' : t.amenity ?? t.tourism ?? t.leisure);

export const keyOf = (e: Element) => `${e.type}/${e.id}`;
export const nowKey = (e: Element) => e.now ?? keyOf(e);
/** The map objects to look for. */
export const followed = (copy: Copy) => [...new Set(copy.elements.flatMap((e) => [nowKey(e), keyOf(e), ...(e.before ?? []), ...(e.near ?? []).map((n) => n.key)]))];
export const isOff = (e: Element) => !!(e.lost || e.moved);
/** What the site may show. */
export const onMap = (copy: Copy) => copy.elements.filter((e) => !isOff(e));

export type Box = { minlat: number; maxlat: number; minlon: number; maxlon: number };
const STEP = 0.0003;
export const MOVED = 0.001; // about 30 and 100 metres
export const boxOf = (e: Element, step = STEP): Box | null => {
  const b = e.bounds as Box | undefined, c = e.center as { lat: number; lon: number } | undefined;
  const x = b ?? (c && { minlat: c.lat, maxlat: c.lat, minlon: c.lon, maxlon: c.lon });
  return x ? { minlat: x.minlat - step, maxlat: x.maxlat + step, minlon: x.minlon - step, maxlon: x.maxlon + step } : null;
};
export const within = (b: Box | null, p: Point | undefined) => !!b && !!p && p[0] >= b.minlat && p[0] <= b.maxlat && p[1] >= b.minlon && p[1] <= b.maxlon;

const middleOf = (e: Element): Point | undefined => { const c = e.center as { lat: number; lon: number } | undefined; return c && [c.lat, c.lon]; };
/** Where a point still counts as this place: up to 100 metres from where the site shows it. */
export const reachOf = (e: Element) => boxOf(e.spot ? { ...e, bounds: undefined, center: { lat: e.spot[0], lon: e.spot[1] } } : e, MOVED);
/** Is the place the site shows at `spot` still there, by this drawing of it? Yes when nobody can tell. */
const isAt = (drawing: Element, spot: Point | undefined) => { const box = boxOf(drawing, MOVED); return !box || !spot || within(box, spot); };

/** How a place is called for the editor: a playground without a name is known by the park around it. */
export function called(e: Element, copy: Copy): string {
  if (e.tags?.name) return e.tags.name;
  const c = e.center as { lat: number; lon: number } | undefined;
  const around = copy.elements.filter((p) => p.tags?.name && p.bounds && kindOf(p.tags) === 'green' && c && within(p.bounds as Box, [c.lat, c.lon]));
  const size = (p: Element) => { const b = p.bounds as Box; return (b.maxlat - b.minlat) * (b.maxlon - b.minlon); };
  return around.length ? `the playground in ${around.sort((a, b) => size(a) - size(b))[0].tags!.name}` : 'a playground without a name';
}

const mark = (built: Copy) => `${built.date} ${createHash('sha1').update(JSON.stringify(built.elements)).digest('hex').slice(0, 12)}`;
/**
 * A new checked-in copy has the new objects; known places go on under the number they have on the site. It is some weeks old: what it does not
 * have is watched, because it may have been restored since. The website only ever changes the date of a place that an editor published, not its
 * position: a place that is now somewhere else has to go off first.
 */
export function adoptIds(built: Copy, kept: Copy | null): Copy {
  const has = new Map(built.elements.map((e) => [keyOf(e), e])), known = new Map<string, Element>(), away: Element[] = [];
  for (const k of kept?.elements ?? []) {
    const all = [...new Set([nowKey(k), keyOf(k), ...(k.before ?? [])])].filter((x) => has.has(x) && !known.has(x));
    if (!all.length) { if (!has.has(keyOf(k))) away.push({ ...k, lost: k.lost ?? { on: built.date } }); continue; }
    const offTheSite = isOff(k) && !kept!.partial, spot = offTheSite ? undefined : k.spot ?? middleOf(k); // what families see now
    const first = all.find((x) => isAt(has.get(x)!, spot)) ?? all[0], now = has.get(first)!, moved = !isAt(now, spot) || (!!k.moved && !offTheSite);
    const rest = all.filter((x) => x !== first && isAt(has.get(x)!, moved ? middleOf(now) : spot)), hits = [first, ...rest]; // another drawing somewhere else is another place
    if (first !== keyOf(k) && !rest.includes(keyOf(k))) has.delete(keyOf(k)); // but there is only one place with this number
    const near = rest.map((x) => ({ key: x, tags: has.get(x)!.tags ?? {} })), before = (k.before ?? []).filter((x) => x !== first);
    hits.forEach((x) => known.set(x, k));
    has.set(first, { ...now, type: k.type, id: k.id, ...(first !== keyOf(k) && { now: first }), ...(before.length && { before }), ...(near.length && { near }),
      ...(moved ? { moved } : spot && middleOf(now) && String(spot) !== String(middleOf(now)) && { spot }) });
    rest.forEach((x) => has.delete(x)); // one place, whatever is still drawn
  }
  return { ...built, from: mark(built), elements: [...has.values(), ...away] };
}
/** The copy in the store goes on, until another copy of the map is checked in: that one also has the new playgrounds. An older one is no news. */
export const startFrom = (built: Copy, kept: Copy | null): Copy => {
  const from = kept?.from ?? mark(built);
  if (!kept || !(from === mark(built) || built.date < from.slice(0, 10))) return adoptIds(built, kept);
  const { partial, ...copy } = kept;
  return { ...copy, from, elements: partial ? kept.elements : kept.elements.map(({ moved, ...e }) => e as Element) }; // the site read the places without the moved ones
};
