// Reads OpenStreetMap's daily change files.
import { boxOf, followed, kindOf, MOVED, within, type Box, type Copy, type Point, type Tags } from './copy';

/** A known object in a change file, as the file leaves it. tags: null when it was removed from the map.
 * at: where a point is now; null: outside the town. */
interface Seen { version: number; tags: Tags | null; at?: Point | null }
/** A park, square, playground... that exists at the end of the file, wherever in the world: it may be a known place that was drawn again.
 * members: known objects it is made of; at: its corners in our town, as far as they are in the file. */
interface Drawn { key: string; version: number; tags: Tags; members: string[]; at: Point[] }
export interface Day { found: Map<string, Seen>; drawn: Map<string, Drawn> }

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (raw: string) => Buffer.from(raw, 'latin1').toString('utf8').replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : NAMED[name] ?? all));
const EDIT = / changeset="(\d+)"/;
const PLACE = /<tag k="(?:leisure|place|amenity|tourism)" v="(?:playground|park|garden|recreation_ground|square|library|toy_library|museum|theme_park|zoo)"/g;

/** The digits two coordinates start with, to skip the points of the rest of the world quickly. */
const start = (a: number, b: number) => { const x = a.toFixed(7), y = b.toFixed(7); let n = 0; while (n < x.length && x[n] === y[n]) n++; return x.slice(0, n).replace('.', '\\.'); };

/** Reads one change file in pieces (as latin1, so that a letter cut in two stays whole). It is about 1 GB: only few objects are looked at closely. */
export class ChangeReader implements Day {
  found = new Map<string, Seen>();
  drawn = new Map<string, Drawn>();
  private ids: Set<string>; private box: Box | null; private points: RegExp | null;
  private refs = new Map<string, string[]>(); private nodes = new Map<string, { version: number; at: Point | null }>(); // points that were in our town; null: and left it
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
      d.at = (this.refs.get(key) ?? []).flatMap((r) => (r.startsWith('way/') ? this.lines.get(r) ?? [] : [r])).flatMap((r) => { const p = this.nodes.get(r)?.at; return p ? [p] : []; });
      if (!d.at.length && !d.members.length) this.drawn.delete(key); // elsewhere in the world, or nobody knows where
    }
    if (this.box) for (const [key, x] of this.found) if (x.tags && key.startsWith('node/')) x.at = this.nodes.get(key.slice(5))?.at ?? null;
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
  /** A file can have several versions of a point: the newest one says where it is. */
  private place(id: string, head: string, at: Point | null) {
    const version = Number(/ version="(\d+)"/.exec(head)?.[1]), was = this.nodes.get(id);
    if (!was || version >= was.version) this.nodes.set(id, { version, at });
  }
  private scan(text: string) {
    const corners = (body: string) => [...body.matchAll(/<nd ref="(\d+)"/g)].map((x) => x[1]);
    const objectAt = (i: number) => Math.max(...['node', 'way', 'relation'].map((x) => text.lastIndexOf(`<${x} id="`, i)));
    if (this.points) for (const m of text.matchAll(this.points)) {
      const p: Point = [Number(m[1]), Number(m[2])];
      if (!within(this.box, p)) continue;
      const head = text.slice(text.lastIndexOf('<node id="', m.index), m.index), id = /^<node id="(\d+)"/.exec(head)?.[1];
      if (id) { this.place(id, head, p); this.edits.add(EDIT.exec(head)?.[1] ?? ''); }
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
      if (m[2] === 'node' && this.nodes.has(m[3])) { // was it put outside our town?
        const head = text.slice(m.index, text.indexOf('>', m.index) + 1), p = / lat="([-\d.]+)" lon="([-\d.]+)"/.exec(head);
        if (p && !within(this.box, [Number(p[1]), Number(p[2])])) this.place(m[3], head, null);
      }
      if (m[2] === 'way' && (this.lines.has(key) || this.edits.has(EDIT.exec(text.slice(m.index, text.indexOf('>', m.index) + 1))?.[1] ?? '-'))) this.lines.set(key, corners(this.object(text, m.index)!.body)); // the points come first in a file
      if (!drawn && !this.ids.has(key)) continue;
      const o = this.object(text, m.index)!;
      if (drawn && o.version >= drawn.version && (this.deleting || kindOf(o.tags) !== kindOf(drawn.tags))) { this.drawn.delete(key); this.ended.set(key, o.version); }
      if (!this.ids.has(key)) continue;
      const was = this.found.get(key), newer = !was || o.version >= was.version;
      this.found.set(key, { version: newer ? o.version : was.version, tags: newer ? (this.deleting ? null : o.tags) : was.tags });
    }
  }
}
