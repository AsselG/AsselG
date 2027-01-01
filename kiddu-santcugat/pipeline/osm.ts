import type { DraftItem } from '../lib/contexts/gathering/domain/draft';
import { norm } from '../lib/contexts/gathering/domain/venues';
import { distanceKm } from '../lib/geo';
import type { OpeningHours, Theme, Weekday } from '../lib/types';
import type { Verified } from './verify';

/** One element from an OpenStreetMap (Overpass) answer. Data © OpenStreetMap contributors, ODbL: every place links to its page there. */
export interface OsmElement {
  type: 'node' | 'way' | 'relation'; id: number; tags?: Record<string, string>;
  lat?: number; lon?: number; center?: { lat: number; lon: number };
  bounds?: { minlat: number; maxlat: number; minlon: number; maxlon: number };
}

/** Which OpenStreetMap tags are places a family can go to. Parks and squares count only with a playground in them. */
const KINDS: { tag: string; values: string[]; themes: Theme[]; indoor: boolean; free?: boolean }[] = [
  { tag: 'amenity', values: ['library', 'toy_library'], themes: ['education'], indoor: true, free: true },
  { tag: 'tourism', values: ['museum'], themes: ['education', 'art'], indoor: true },
  { tag: 'tourism', values: ['theme_park', 'zoo'], themes: ['fun'], indoor: false },
  { tag: 'leisure', values: ['indoor_play', 'trampoline_park', 'bowling_alley'], themes: ['fun'], indoor: true },
  { tag: 'leisure', values: ['ice_rink'], themes: ['sport'], indoor: true },
  { tag: 'leisure', values: ['water_park', 'miniature_golf'], themes: ['fun', 'sport'], indoor: false },
];
const GREEN = ['park', 'garden', 'recreation_ground'];
/** Defaults; config/site.yaml can set pipeline.playground_near_km and pipeline.same_place_km. */
const NEAR_KM = 0.06, SAME_KM = 0.3;

/** Asks only for the town itself (not the whole map area), so the town's name on each place is right. */
export function overpassQuery(town: string): string {
  const any = (tag: string, v: string[]) => `nwr["${tag}"~"^(${v.join('|')})$"]["name"](area.t);`;
  return `[out:json][timeout:20];area["boundary"="administrative"]["admin_level"="8"]["name"="${town.replace(/["\\]/g, '')}"]->.t;(`
    + `nwr["leisure"="playground"](area.t);${any('leisure', GREEN)}nwr["place"="square"]["name"](area.t);`
    + `${KINDS.map((k) => any(k.tag, k.values)).join('')});out tags center bb;`;
}

const DAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const OSM_DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** Reads the simple forms ("Mo-Fr 10:00-20:00; Sa 10:00-14:00"). Anything else is unknown: a wrong time costs a family a trip. */
export function openingHours(v: string | undefined): OpeningHours | undefined {
  if (!v?.trim()) return undefined;
  if (v.trim() === '24/7') return 'always';
  const out: Partial<Record<Weekday, [string, string][]>> = {};
  for (const rule of v.split(';').map((r) => r.trim()).filter(Boolean)) {
    if (/^(PH|SH)(,(PH|SH))? off$/i.test(rule)) continue;
    const m = /^([A-Za-z,-]+) (off|closed|[\d:,\- ]+)$/.exec(rule);
    if (!m) return undefined;
    const days: Weekday[] = [];
    for (const part of m[1].split(',')) {
      if (part === 'PH' || part === 'SH') continue;
      const [a, b = a] = part.split('-').map((d) => OSM_DAYS.indexOf(d));
      if (a < 0 || b < 0) return undefined;
      for (let i = a; ; i = (i + 1) % 7) { days.push(DAYS[i]); if (i === b) break; }
    }
    const ranges: [string, string][] = [];
    if (!/off|closed/.test(m[2])) for (const r of m[2].split(',')) {
      const t = /^\s*(([01]\d|2[0-3]):[0-5]\d)\s*-\s*((([01]\d|2[0-3]):[0-5]\d)|24:00)\s*$/.exec(r);
      if (!t) return undefined;
      ranges.push([t[1], t[3] === '24:00' ? '23:59' : t[3]]);
    }
    for (const d of days) if (ranges.length) out[d] = ranges; else delete out[d];
  }
  return Object.keys(out).length ? out : undefined;
}

const at = (e: OsmElement) => (e.lat != null ? { lat: e.lat, lng: e.lon! } : e.center ? { lat: e.center.lat, lng: e.center.lon } : null);
const isOpenToAll = (t: Record<string, string>) => ['yes', 'permissive', 'public'].includes(t.access ?? 'yes'); // not private, residents, customers...
const GENERIC = /^(parc|zona|area|espai|pati|pista|joc|jocs)( (infantil|de jocs|de joc|infantils|parvulari))*$/;
const inside = (e: OsmElement, p: { lat: number; lng: number }) =>
  !!e.bounds && p.lat >= e.bounds.minlat && p.lat <= e.bounds.maxlat && p.lng >= e.bounds.minlon && p.lng <= e.bounds.maxlon;
const size = (e: OsmElement) => (e.bounds ? (e.bounds.maxlat - e.bounds.minlat) * (e.bounds.maxlon - e.bounds.minlon) : 0);

export function osmPlaces(elements: OsmElement[], ctx: { now: string; town: string; nearKm?: number; sameKm?: number }): { key: string; v: Verified }[] {
  const out = new Map<string, { key: string; v: Verified }>();
  const add = (e: OsmElement, name: string, k: { themes: Theme[]; indoor: boolean; free?: boolean; publicSpace?: boolean }, facilities: string[]) => {
    const pos = at(e), t = e.tags ?? {};
    if (!pos) return;
    const fac = [...facilities, ...(t.toilets === 'yes' ? ['Toilets'] : []), ...(t.wheelchair === 'yes' ? ['Wheelchair access'] : [])];
    const age = (v?: string) => (v && /^\d{1,2}$/.test(v) && Number(v) <= 17 ? Number(v) : null);
    const street = t['addr:street'] && `${t['addr:street']}${t['addr:housenumber'] ? `, ${t['addr:housenumber']}` : ''}`;
    // Listed hours we cannot read stay "not specified": only a place without any is simply open.
    const item: DraftItem = {
      id: '', type: 'place', status: 'draft', title: { ca: name }, originalLanguage: 'ca', descriptionAiGenerated: false,
      themes: k.themes, ageMin: age(t.min_age), ageMax: age(t.max_age), price: t.fee === 'yes' ? null : t.fee === 'no' || k.free ? 0 : null,
      indoor: k.indoor, lat: Math.round(pos.lat * 1e6) / 1e6, lng: Math.round(pos.lng * 1e6) / 1e6,
      address: street, town: ctx.town, placeName: name, openingHours: openingHours(t.opening_hours), publicSpace: (k.publicSpace && !t.opening_hours && t.fee !== 'yes') || undefined, facilities: fac.length ? fac : undefined,
      sourceUrl: `https://www.openstreetmap.org/${e.type}/${e.id}`, lastChecked: ctx.now.slice(0, 10),
    };
    const key = `osm|${e.type}/${e.id}`;
    out.set(key, { key, v: { item, evidence: { title: name, date: null, price: null, age: null, place: name }, issues: [], confidence: 1 } });
  };

  const playgrounds = elements.filter((e) => e.tags?.leisure === 'playground' && isOpenToAll(e.tags) && at(e));
  const greens = elements.filter((e) => e.tags?.name && isOpenToAll(e.tags) && (GREEN.includes(e.tags.leisure ?? '') || e.tags.place === 'square') && at(e));
  for (const pg of playgrounds) {
    const pos = at(pg)!, own = pg.tags?.name;
    if (own && !GENERIC.test(norm(own))) { add(pg, own, { themes: ['fun'], indoor: false, free: true, publicSpace: true }, ['Playground']); continue; }
    // No name of its own: the smallest park or square around it, else the nearest one a few steps away.
    const around = greens.filter((g) => inside(g, pos)).sort((a, b) => size(a) - size(b))[0];
    const d = (g: OsmElement) => distanceKm(pos.lat, pos.lng, at(g)!.lat, at(g)!.lng);
    const near = around ?? greens.filter((g) => d(g) <= (ctx.nearKm ?? NEAR_KM)).sort((a, b) => d(a) - d(b))[0];
    if (near && !GENERIC.test(norm(near.tags!.name))) add(near, near.tags!.name, { themes: ['fun', 'nature'], indoor: false, free: true, publicSpace: true }, ['Playground']);
  }
  for (const e of elements) {
    const t = e.tags ?? {}, k = KINDS.find((x) => x.values.includes(t[x.tag] ?? ''));
    if (k && t.name && isOpenToAll(t)) add(e, t.name, k, []);
  }
  // The same place drawn twice (a point and an outline with the same name): keep one.
  const names = new Map<string, string>();
  for (const [key, { v }] of out) {
    const n = norm(v.item.title.ca!), other = names.get(n);
    if (other && distanceKm(v.item.lat!, v.item.lng!, out.get(other)!.v.item.lat!, out.get(other)!.v.item.lng!) < (ctx.sameKm ?? SAME_KM)) out.delete(key); else names.set(n, key);
  }
  return [...out.values()];
}
