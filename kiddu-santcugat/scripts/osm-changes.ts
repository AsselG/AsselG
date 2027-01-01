// Keeps data/osm-extract.json up to date with OpenStreetMap's own daily change files (data (c) OpenStreetMap contributors, ODbL).
// Known places only: new names, new tags, drawn again, removed, restored.
// New playgrounds and moved outlines come with a new copy (scripts/osm_extract.py).
import { createHash } from 'node:crypto';

/**
 * A place on the map. It keeps its own number (type, id) for good, so an editor's decision stays.
 * now: the object that shows it today, when somebody drew it again; before: the ones that did earlier (an edit can be taken back).
 * near: other drawings that may take over when this one is removed.
 * lost: no longer on the map since that day. It is not shown, but watched for some months in case it is restored or drawn again.
 */
interface Near { key: string; tags: Tags }
type Point = [number, number];
export interface Element { type: 'node' | 'way' | 'relation'; id: number; now?: string; before?: string[]; near?: Near[]; lost?: { on: string }; tags?: Record<string, string>; [k: string]: unknown }
/** from: the date of the checked-in copy this one was made from, and a mark of its content. */
export interface Copy { credit: string; date: string; area: string; from?: string; elements: Element[] }
type Tags = Record<string, string>;
/** A known object in a change file, as the file leaves it. tags: null when it was removed from the map.
 * at: where a point is now; null: outside the town. */
interface Seen { version: number; tags: Tags | null; at?: Point | null }
/** A park, square, playground... that exists at the end of the file, wherever in the world: it may be a known place that was drawn again.
 * members: known objects it is made of; at: its corners in our town, as far as they are in the file. */
interface Drawn { key: string; version: number; tags: Tags; members: string[]; at: Point[] }
export interface Day { found: Map<string, Seen>; drawn: Map<string, Drawn> }

/** What pipeline/osm.ts reads. Nothing about the people who draw the map is kept. */
const KEEP = ['name', 'leisure', 'place', 'amenity', 'tourism', 'access', 'opening_hours', 'min_age', 'max_age', 'fee', 'toilets', 'wheelchair', 'addr:street', 'addr:housenumber'];
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (raw: string) => Buffer.from(raw, 'latin1').toString('utf8').replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : NAMED[name] ?? all));

const GREEN = ['park', 'garden', 'recreation_ground'];
/** What kind of place it is. A park may become a square, but not a playground. */
const kindOf = (t: Tags | null | undefined) => (!t ? undefined : t.leisure === 'playground' ? 'playground' : GREEN.includes(t.leisure) || t.place === 'square' ? 'green' : t.amenity ?? t.tourism ?? t.leisure);
const EDIT = / changeset="(\d+)"/;
const PLACE = /<tag k="(?:leisure|place|amenity|tourism)" v="(?:playground|park|garden|recreation_ground|square|library|toy_library|museum|theme_park|zoo)"/g;
const keyOf = (e: Element) => `${e.type}/${e.id}`;
const nowKey = (e: Element) => e.now ?? keyOf(e);
/** The map objects to look for. */
export const followed = (copy: Copy) => [...new Set(copy.elements.flatMap((e) => [nowKey(e), keyOf(e), ...(e.before ?? []), ...(e.near ?? []).map((n) => n.key)]))];
/** What the site may show. */
export const onMap = (copy: Copy) => copy.elements.filter((e) => !e.lost);

type Box = { minlat: number; maxlat: number; minlon: number; maxlon: number };
const STEP = 0.0003, MOVED = 0.001; // about 30 and 100 metres
const boxOf = (e: Element, step = STEP): Box | null => {
  const b = e.bounds as Box | undefined, c = e.center as { lat: number; lon: number } | undefined;
  const x = b ?? (c && { minlat: c.lat, maxlat: c.lat, minlon: c.lon, maxlon: c.lon });
  return x ? { minlat: x.minlat - step, maxlat: x.maxlat + step, minlon: x.minlon - step, maxlon: x.maxlon + step } : null;
};
const within = (b: Box | null, p: Point | undefined) => !!b && !!p && p[0] >= b.minlat && p[0] <= b.maxlat && p[1] >= b.minlon && p[1] <= b.maxlon;
/** The digits two coordinates start with, to skip the points of the rest of the world quickly. */
const start = (a: number, b: number) => { const x = a.toFixed(7), y = b.toFixed(7); let n = 0; while (n < x.length && x[n] === y[n]) n++; return x.slice(0, n).replace('.', '\\.'); };

/** Reads one change file in pieces (as latin1, so that a letter cut in two stays whole). It is about 1 GB: only few objects are looked at closely. */
export class ChangeReader implements Day {
  found = new Map<string, Seen>();
  drawn = new Map<string, Drawn>();
  private ids: Set<string>; private box: Box | null; private points: RegExp | null;
  private refs = new Map<string, string[]>(); private nodes = new Map<string, Point>(); // points in our town
  private edits = new Set<string>(); private lines = new Map<string, string[]>(); // the lines of the edits that touched them: borders of a group. Forgotten with this reader
  private ended = new Map<string, number>(); // drawn in this file, and removed or closed in it as well: with which version
  private rest = ''; private deleting = false;
  constructor(copy: Copy) {
    this.ids = new Set(followed(copy));
    const all = copy.elements.map((e) => boxOf(e, MOVED)).filter((b) => !!b);
    this.box = all.length ? { minlat: Math.min(...all.map((b) => b.minlat)), maxlat: Math.max(...all.map((b) => b.maxlat)), minlon: Math.min(...all.map((b) => b.minlon)), maxlon: Math.max(...all.map((b) => b.maxlon)) } : null;
    this.points = this.box && new RegExp(` lat="(${start(this.box.minlat, this.box.maxlat)}[\\d.]*)" lon="(${start(this.box.minlon, this.box.maxlon)}[\\d.]*)"`, 'g');
  }
  push(piece: string) {
    const text = this.rest + piece, cut = Math.max(...['node', 'way', 'relation'].map((x) => text.lastIndexOf(`<${x} id="`))); // the last object may not be whole yet
    if (cut > 0) this.scan(text.slice(0, cut));
    this.rest = cut > 0 ? text.slice(cut) : text;
  }
  end() {
    if (!this.rest.includes('</osmChange>')) throw new Error('the change file is cut off');
    this.scan(this.rest); this.rest = '';
    for (const [key, d] of this.drawn) {
      d.at = (this.refs.get(key) ?? []).flatMap((r) => (r.startsWith('way/') ? this.lines.get(r) ?? [] : [r])).flatMap((r) => { const p = this.nodes.get(r); return p ? [p] : []; });
      if (!d.at.length && !d.members.length) this.drawn.delete(key); // elsewhere in the world, or nobody knows where
    }
    if (this.box) for (const [key, x] of this.found) if (x.tags && key.startsWith('node/')) x.at = this.nodes.get(key.slice(5)) ?? null;
  }
  private object(text: string, from: number) {
    const open = /<(node|way|relation) id="(\d+)"(?:[^">]|"[^"]*")*>/y; open.lastIndex = from;
    const m = open.exec(text);
    if (!m) return null;
    const body = m[0].endsWith('/>') ? '' : text.slice(from + m[0].length, text.indexOf(`</${m[1]}>`, from)), tags: Tags = {};
    for (const t of body.matchAll(/<tag k="([^"]*)" v="([^"]*)"/g)) tags[plain(t[1])] = plain(t[2]);
    const attr = (name: string) => new RegExp(` ${name}="(\\d+)"`).exec(m[0])?.[1] ?? '';
    return { key: `${m[1]}/${m[2]}`, version: Number(attr('version')), tags, body, end: from + m[0].length + body.length };
  }
  private scan(text: string) {
    const corners = (body: string) => [...body.matchAll(/<nd ref="(\d+)"/g)].map((x) => x[1]);
    const objectAt = (i: number) => Math.max(...['node', 'way', 'relation'].map((x) => text.lastIndexOf(`<${x} id="`, i)));
    if (this.points) for (const m of text.matchAll(this.points)) {
      const p: Point = [Number(m[1]), Number(m[2])];
      if (!within(this.box, p)) continue;
      const head = text.slice(text.lastIndexOf('<node id="', m.index), m.index), id = /^<node id="(\d+)"/.exec(head)?.[1];
      if (id) { this.nodes.set(id, p); this.edits.add(EDIT.exec(head)?.[1] ?? ''); }
    }
    let end = 0;
    for (const m of text.matchAll(PLACE)) {
      if (m.index < end) continue; // the same object
      const from = objectAt(m.index), o = from < 0 ? null : this.object(text, from);
      if (!o) continue;
      end = o.end;
      if (o.version < Math.max(this.drawn.get(o.key)?.version ?? 0, this.ended.get(o.key) ?? 0)) continue;
      const members = [...o.body.matchAll(/<member type="(\w+)" ref="(\d+)"/g)].map((x) => `${x[1]}/${x[2]}`).filter((x) => this.ids.has(x));
      const playground = kindOf(o.tags) === 'playground';
      if (!members.length && !o.tags.name && !playground) continue;
      this.drawn.set(o.key, { key: o.key, version: o.version, tags: o.tags, members, at: [] });
      this.refs.set(o.key, o.key.startsWith('node/') ? [o.key.slice(5)] : o.key.startsWith('way/') ? corners(o.body) : [...o.body.matchAll(/<member type="way" ref="(\d+)"/g)].map((x) => `way/${x[1]}`));
    }
    for (const m of text.matchAll(/<(?:(create|modify|delete)>|(node|way|relation) id="(\d+)")/g)) {
      if (m[1]) { this.deleting = m[1] === 'delete'; continue; }
      const key = `${m[2]}/${m[3]}`, drawn = this.drawn.get(key);
      if (m[2] === 'way' && this.edits.has(EDIT.exec(text.slice(m.index, text.indexOf('>', m.index) + 1))?.[1] ?? '-')) this.lines.set(key, corners(this.object(text, m.index)!.body)); // the points come first in a file
      if (!drawn && !this.ids.has(key)) continue;
      const o = this.object(text, m.index)!;
      if (drawn && o.version >= drawn.version && (this.deleting || kindOf(o.tags) !== kindOf(drawn.tags))) { this.drawn.delete(key); this.ended.set(key, o.version); }
      if (!this.ids.has(key)) continue;
      const was = this.found.get(key), newer = !was || o.version >= was.version;
      this.found.set(key, { version: newer ? o.version : was.version, tags: newer ? (this.deleting ? null : o.tags) : was.tags });
    }
  }
}

/**
 * The copy after one more day. The days are given in their order, each read with the copy of the day before: so a place only ever follows
 * an object that still exists at the end of the day, and its removal is seen whenever it comes.
 */
export function applyDay(copy: Copy, day: Day, date: string, watchDays: number): Copy {
  const kept = (t: Tags) => Object.fromEntries(KEEP.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
  const taken = new Set(copy.elements.map(nowKey)); // the playground next door is not a new drawing of this one
  const drawn = [...day.drawn.values()];
  const elements = copy.elements.flatMap((e): Element[] => {
    const key = nowKey(e), x = day.found.get(key), kind = kindOf(e.tags), { lost, now, before, near, ...bare } = e, old = [key, keyOf(e), ...(before ?? [])];
    const alive = (k: string) => { // a point that was put far away is not this place any more
      const f = day.found.get(k);
      return f?.tags && kindOf(f.tags) === kind && (f.at === undefined || (f.at && within(boxOf(e, MOVED), f.at))) ? f.tags : null;
    };
    // Other drawings of it, as this day leaves them: a group around an old outline, or on the same spot a playground or something with the same name.
    const others = (near ?? []).flatMap((n): Near[] => { const t = alive(n.key); return !day.found.has(n.key) ? [n] : t ? [{ key: n.key, tags: kept(t) }] : []; });
    for (const k of old) { const t = k !== key && !others.some((n) => n.key === k) && alive(k); if (t) others.push({ key: k, tags: kept(t) }); } // an older drawing was restored
    for (const d of drawn) {
      if (kindOf(d.tags) !== kind || taken.has(d.key) || old.includes(d.key) || others.some((n) => n.key === d.key)) continue;
      const box = boxOf(e), middle = d.at.length ? [0, 1].map((i) => d.at.reduce((sum, p) => sum + p[i], 0) / d.at.length) as Point : undefined;
      const here = d.members.some((m) => old.includes(m)) || (kind === 'playground' && within(box, middle)) || (!!e.tags?.name && d.tags.name === e.tags.name && d.at.some((p) => within(box, p)));
      if (here) others.push({ key: d.key, tags: kept(d.tags) });
    }
    const shownBy = (other: string, tags: Tags): Element => {
      const older = [...new Set([...(before ?? []), key])].filter((k) => k !== other && k !== keyOf(e)), rest = others.filter((n) => n.key !== other);
      return { ...bare, ...(other !== keyOf(e) && { now: other }), ...(older.length && { before: older }), ...(rest.length && { near: rest }), tags: kept(tags) };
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

const mark = (built: Copy) => `${built.date} ${createHash('sha1').update(JSON.stringify(built.elements)).digest('hex').slice(0, 12)}`;
/**
 * A new checked-in copy has the new objects; known places go on under the number they have on the site. It is some weeks old: what it does not
 * have is watched, because it may have been restored since.
 */
export function adoptIds(built: Copy, kept: Copy | null): Copy {
  const has = new Map(built.elements.map((e) => [keyOf(e), e])), known = new Map<string, Element>(), away: Element[] = [];
  for (const k of kept?.elements ?? []) {
    const hits = [...new Set([nowKey(k), keyOf(k), ...(k.before ?? [])])].filter((x) => has.has(x) && !known.has(x));
    if (!hits.length) { if (!has.has(keyOf(k))) away.push({ ...k, lost: k.lost ?? { on: built.date } }); continue; }
    const [first, ...rest] = hits, now = has.get(first)!, near = rest.map((x) => ({ key: x, tags: has.get(x)!.tags ?? {} })), before = (k.before ?? []).filter((x) => x !== first);
    hits.forEach((x) => known.set(x, k));
    has.set(first, { ...now, type: k.type, id: k.id, ...(first !== keyOf(k) && { now: first }), ...(before.length && { before }), ...(near.length && { near }) });
    rest.forEach((x) => has.delete(x)); // one place, whatever is still drawn
  }
  return { ...built, from: mark(built), elements: [...has.values(), ...away] };
}
/** The copy in the store goes on, until another copy of the map is checked in: that one also has the new playgrounds. An older one is no news. */
export const startFrom = (built: Copy, kept: Copy | null): Copy => {
  const from = kept?.from ?? mark(built);
  return kept && (from === mark(built) || built.date < from.slice(0, 10)) ? { ...kept, from } : adoptIds(built, kept);
};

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

/** How a place is called for the editor: a playground without a name is known by the park around it. */
export function called(e: Element, copy: Copy): string {
  if (e.tags?.name) return e.tags.name;
  const c = e.center as { lat: number; lon: number } | undefined;
  const around = copy.elements.filter((p) => p.tags?.name && p.bounds && kindOf(p.tags) === 'green' && c && within(p.bounds as Box, [c.lat, c.lon]));
  const size = (p: Element) => { const b = p.bounds as Box; return (b.maxlat - b.minlat) * (b.maxlon - b.minlon); };
  return around.length ? `the playground in ${around.sort((a, b) => size(a) - size(b))[0].tags!.name}` : 'a playground without a name';
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / 86_400_000);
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

/** A fetch that answers the pipeline's question to the live map service from our copy. Everything else goes out as usual. */
export function answerWith(real: typeof fetch, service: string, copy: Copy): typeof fetch {
  const at = new URL(service);
  return async (input, init) => {
    const u = new URL(input instanceof Request ? input.url : String(input));
    if (u.origin !== at.origin) return real(input, init);
    if (u.pathname !== at.pathname) return new Response(null, { status: 404 }); // robots.txt: we ask that site nothing
    return new Response(JSON.stringify({ ...copy, elements: onMap(copy) }), { headers: { 'content-type': 'application/json' } });
  };
}
