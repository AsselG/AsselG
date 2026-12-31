// Round 16: single cases for scripts/osm-changes.ts. Pure logic, no store, no network.   npx tsx docs/reviews/probes/round16-logic.mts
import { ChangeReader, applyDays, onMap, startFrom, type Copy } from '../../../scripts/osm-changes';
const T = (t: Record<string, string>) => Object.entries(t).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('');
const way = (id: number, v: number, t: Record<string, string>, cs: number) => `<way id="${id}" version="${v}" changeset="${cs}">${T(t)}</way>`;
const c = (o: string) => `<create>${o}</create>`, m = (o: string) => `<modify>${o}</modify>`, d = (o: string) => `<delete>${o}</delete>`;
const run = async (copy: Copy, bodies: string[], last: string) => (await applyDays(copy, bodies.map((_, i) => i), last, 180, async (n, now) => { const r = new ChangeReader(now); r.push(`<osmChange>${bodies[n]}</osmChange>`); r.end(); return r; })).next;
const el = (id: number, tags: Record<string, string>) => ({ type: 'way' as const, id, tags, center: { lat: 41.47, lon: 2.08 }, bounds: { minlat: 41.4699, maxlat: 41.4701, minlon: 2.0799, maxlon: 2.0801 } });
const show = (x: Copy) => JSON.stringify(onMap(x).map((e) => [`${e.type}/${e.id}`, e.now, e.tags, e.center]));
const lib = { amenity: 'library', name: 'Biblioteca X' }, park = { leisure: 'park', name: 'Parc X' };
const base = (t: Record<string, string>): Copy => ({ credit: '', area: 'a', date: '2027-01-01', from: '2026-11-29', elements: [el(1, t)] });
const far = (id: number, t: Record<string, string>, cs: number) => `<create><node id="${id}" version="1" changeset="${cs}" lat="41.4900000" lon="2.0400000">${T(t)}</node></create>`;
console.log('L1 library removed here and drawn 4 km away, same name, same edit:', show(await run(base(lib), [far(70, lib, 5) + d(way(1, 2, {}, 5))], '2027-01-06')));
console.log('L2 the library is a point and the point itself is moved 4 km:', show(await run({ ...base(lib), elements: [{ ...el(1, lib), type: 'node' }] }, [m(`<node id="1" version="2" changeset="5" lat="41.4900000" lon="2.0400000">${T(lib)}</node>`)], '2027-01-06')));
console.log('L3 removed in edit 6; edit 5 only corrected a tag and touched the same name in another town:', show(await run(base(park), [m(way(1, 2, park, 5)) + far(71, park, 5) + d(way(1, 3, {}, 6))], '2027-01-06')));
// a new checked-in copy, made from a release that is older than what the store already knows
const restored = await run(base(park), [d(way(1, 2, {}, 5)), '', '', '', '', m(way(1, 3, park, 6))], '2027-01-08');
console.log('N1 store: removed on 3 Jan, restored on 8 Jan:', show(restored));
const built: Copy = { credit: '', area: 'a', date: '2027-01-05', elements: [] };
const n1 = await run(startFrom(built, restored), ['', '', '', m(way(1, 3, park, 6)), ''], '2027-01-09');
console.log('   a copy made of 5 Jan is checked in, days 5-9 Jan are read:', show(n1), 'watched:', n1.elements.length);
const twice = await run(base(park), [c(way(50, 1, park, 5)) + d(way(1, 2, {}, 5)), '', '', '', '', c(way(60, 1, park, 6)) + d(way(50, 2, {}, 6))], '2027-01-08');
console.log('N2 store: drawn again on 3 Jan (50) and on 8 Jan (60):', show(twice));
console.log('   a copy made of 5 Jan has 50:', show(await run(startFrom({ ...built, elements: [el(50, park)] }, twice), ['', '', '', c(way(60, 1, park, 6)) + d(way(50, 2, {}, 6)), ''], '2027-01-09')));
