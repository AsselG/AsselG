// Keeps data/osm-extract.json up to date with OpenStreetMap's own daily change files (data (c) OpenStreetMap contributors, ODbL).
// Known places only: new names, new tags, drawn again, removed. New playgrounds and moved outlines come with a new copy (scripts/osm_extract.py).

/** now: the map object that shows this place today, when somebody drew it again. The place keeps its own number, so an editor's decision stays. */
export interface Element { type: 'node' | 'way' | 'relation'; id: number; now?: string; tags?: Record<string, string>; [k: string]: unknown }
export interface Copy { credit: string; date: string; area: string; elements: Element[] }
type Tags = Record<string, string>;
/** A known object in a change file. tags: null when it was removed from the map; edits: the edits that touched it. */
interface Seen { version: number; tags: Tags | null; edits: string[] }
/** A park, square, playground... in a change file, wherever in the world: it may be a known place that was drawn again. */
interface Drawn { key: string; version: number; tags: Tags; edit: string; members: string[] }
export interface Day { found: Map<string, Seen>; drawn: Drawn[] }

/** What pipeline/osm.ts reads. Nothing about the people who draw the map is kept. */
const KEEP = ['name', 'leisure', 'place', 'amenity', 'tourism', 'access', 'opening_hours', 'min_age', 'max_age', 'fee', 'toilets', 'wheelchair', 'addr:street', 'addr:housenumber'];
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (raw: string) => Buffer.from(raw, 'latin1').toString('utf8').replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : NAMED[name] ?? all));

const GREEN = ['park', 'garden', 'recreation_ground'];
/** What kind of place it is. A park may become a square, but not a playground. */
const kindOf = (t: Tags | null | undefined) => (!t ? undefined : t.leisure === 'playground' ? 'playground' : GREEN.includes(t.leisure) || t.place === 'square' ? 'green' : t.amenity ?? t.tourism ?? t.leisure);
const PLACE = /<tag k="(?:leisure|place|amenity|tourism)" v="(?:playground|park|garden|recreation_ground|square|library|toy_library|museum|theme_park|zoo)"/g;
const keyOf = (e: Element) => `${e.type}/${e.id}`;
/** The map objects to look for. */
export const followed = (copy: Copy) => copy.elements.map((e) => e.now ?? keyOf(e));

/** Reads one change file in pieces (as latin1, so that a letter cut in two stays whole). It is about 1 GB: only few objects are looked at closely. */
export class ChangeReader implements Day {
  found = new Map<string, Seen>();
  drawn: Drawn[] = [];
  private ids: Set<string>; private rest = ''; private deleting = false;
  constructor(ids: Iterable<string>) { this.ids = new Set(ids); }
  push(piece: string) {
    const text = this.rest + piece, cut = Math.max(...['node', 'way', 'relation'].map((x) => text.lastIndexOf(`<${x} id="`))); // the last object may not be whole yet
    if (cut > 0) this.scan(text.slice(0, cut));
    this.rest = cut > 0 ? text.slice(cut) : text;
  }
  end() {
    if (!this.rest.includes('</osmChange>')) throw new Error('the change file is cut off');
    this.scan(this.rest); this.rest = '';
  }
  private object(text: string, from: number) {
    const open = /<(node|way|relation) id="(\d+)"(?:[^">]|"[^"]*")*>/y; open.lastIndex = from;
    const m = open.exec(text);
    if (!m) return null;
    const body = m[0].endsWith('/>') ? '' : text.slice(from + m[0].length, text.indexOf(`</${m[1]}>`, from)), tags: Tags = {};
    for (const t of body.matchAll(/<tag k="([^"]*)" v="([^"]*)"/g)) tags[plain(t[1])] = plain(t[2]);
    const attr = (name: string) => new RegExp(` ${name}="(\\d+)"`).exec(m[0])?.[1] ?? '';
    return { key: `${m[1]}/${m[2]}`, version: Number(attr('version')), edit: attr('changeset'), tags, body, end: from + m[0].length + body.length };
  }
  private scan(text: string) {
    for (const m of text.matchAll(/<(?:(create|modify|delete)>|(node|way|relation) id="(\d+)")/g)) {
      if (m[1]) { this.deleting = m[1] === 'delete'; continue; }
      if (!this.ids.has(`${m[2]}/${m[3]}`)) continue;
      const o = this.object(text, m.index)!, was = this.found.get(o.key), newer = !was || o.version >= was.version;
      this.found.set(o.key, { version: newer ? o.version : was.version, tags: newer ? (this.deleting ? null : o.tags) : was.tags, edits: [...(was?.edits ?? []), o.edit] });
    }
    let end = 0;
    for (const m of text.matchAll(PLACE)) {
      if (m.index < end) continue; // the same object
      const o = this.object(text, Math.max(...['node', 'way', 'relation'].map((x) => text.lastIndexOf(`<${x} id="`, m.index))));
      if (!o) continue;
      end = o.end;
      const members = [...o.body.matchAll(/<member type="(\w+)" ref="(\d+)"/g)].map((x) => `${x[1]}/${x[2]}`).filter((x) => this.ids.has(x));
      if (members.length || (o.tags.name && o.edit)) this.drawn.push({ key: o.key, version: o.version, edit: o.edit, tags: o.tags, members });
    }
  }
}

export function applyChanges(copy: Copy, all: Day[], date: string): Copy {
  const last = new Map<string, Seen>();
  for (const day of all) for (const [key, x] of day.found) {
    const was = last.get(key), newer = !was || x.version >= was.version;
    last.set(key, { ...(newer ? x : was), edits: [...(was?.edits ?? []), ...x.edits] });
  }
  const drawn = all.flatMap((d) => d.drawn).sort((a, b) => b.version - a.version);
  const kept = (t: Tags) => Object.fromEntries(KEEP.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
  const elements = copy.elements.flatMap((e) => {
    const key = e.now ?? keyOf(e), x = last.get(key), kind = kindOf(e.tags);
    if (!x) return [e];
    if (x.tags && kindOf(x.tags) === kind) return [{ ...e, tags: kept(x.tags) }];
    // Removed, or no longer a park: was it drawn again? A group around the old outline, or the same name in the same edit.
    const again = drawn.find((d) => d.key !== key && kindOf(d.tags) === kind && (d.members.includes(key) || (!!e.tags?.name && d.tags.name === e.tags.name && x.edits.includes(d.edit))));
    return again ? [{ ...e, now: again.key, tags: kept(again.tags) }] : [];
  });
  return { ...copy, date, elements };
}

/** A new copy of the map has the new objects: they go on under the number the place has on the site. */
export function adoptIds(built: Copy, kept: Copy | null): Copy {
  const was = new Map((kept?.elements ?? []).filter((e) => e.now).map((e) => [e.now!, e]));
  return { ...built, elements: built.elements.map((e) => { const old = was.get(keyOf(e)); return old ? { ...e, type: old.type, id: old.id, now: keyOf(e) } : e; }) };
}

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / 86_400_000);
/** Which daily files bring a copy of day `from` up to date, by the service's state.txt. */
export function daysToRead(state: string, from: string, today: string): { date: string; files: number[]; first: string } {
  const last = Number(/^sequenceNumber=(\d+)$/m.exec(state)?.[1]), date = /^timestamp=(\d{4}-\d\d-\d\d)T/m.exec(state)?.[1];
  if (!last || !date) throw new Error('unexpected state.txt of the change files');
  if (days(date, today) > 2) throw new Error(`the newest change file is old: ${date}`);
  const n = days(from, date);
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
    return new Response(JSON.stringify(copy), { headers: { 'content-type': 'application/json' } });
  };
}
