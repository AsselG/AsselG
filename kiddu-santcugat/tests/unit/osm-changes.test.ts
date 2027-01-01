import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

/** OpenStreetMap's live service refuses the site's servers: the places are kept fresh with OpenStreetMap's own daily change files instead. */
const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-osm-'));
process.env.KIDDU_STORE_DIR = path.join(dir, 'store');
process.env.KIDDU_TEST_HOOKS = '1';
process.env.KIDDU_PLACES_PATH = 'tests/fixtures/places.json';
process.env.KIDDU_SOURCES_PATH = path.join(dir, 'sources.json');
process.env.KIDDU_SITE_OVERRIDES = JSON.stringify({ publishing: { auto_publish: true }, pipeline: { request_delay_ms: 0 } });

const { ChangeReader, adoptIds, answerWith, applyDay, applyDays, called, daysToRead, followed, onMap, startFrom } = await import('../../scripts/osm-changes');
const { runPipeline } = await import('../../pipeline/run');
const { listItems } = await import('../../lib/gathering');
const { store } = await import('../../lib/store');
const copy = (await import('../../data/osm-extract.json')).default as unknown as import('../../scripts/osm-changes').Copy;

const way = (id: number, version: number, tags: Record<string, string>, cs = 9) => `<way id="${id}" version="${version}" timestamp="2026-12-30T10:00:00Z" uid="1" user="a &gt; &quot;b&quot;" changeset="${cs}">\n<nd ref="1"/>\n${Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('\n')}\n</way>`;
const rel = (id: number, version: number, tags: Record<string, string>, members: number[], cs = 9) => `<relation id="${id}" version="${version}" changeset="${cs}">\n${members.map((m) => `<member type="way" ref="${m}" role="outer"/>`).join('\n')}\n${Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('\n')}\n</relation>`;
const file = (body: string) => `<?xml version='1.0' encoding='UTF-8'?>\n<osmChange version="0.6">\n${body}\n</osmChange>\n`;
type Copy = import('../../scripts/osm-changes').Copy;
/** What a file says about these objects. */
const read = (what: string[] | Copy, xml: string, size = 1 << 16) => {
  const c = Array.isArray(what) ? { credit: '', area: '', date: '', elements: what.map((k) => ({ type: k.split('/')[0] as 'way', id: Number(k.split('/')[1]) })) } : what;
  const r = new ChangeReader(c), raw = Buffer.from(xml, 'utf8').toString('latin1');
  for (let i = 0; i < raw.length; i += size) r.push(raw.slice(i, i + size));
  r.end();
  return r;
};

describe('the daily change files of OpenStreetMap', () => {
  it('give the newest version of the places we know, and nothing else', () => {
    const xml = file(`<modify>\n${way(1, 5, { leisure: 'park', name: 'Pla&#231;a d&apos;en Coll &amp; Fills' })}\n${way(1, 4, { name: 'Vell' })}\n${way(77, 2, { leisure: 'park' })}\n<node id="1" version="9" lat="1" lon="2"/>\n</modify>\n<delete>\n${way(2, 3, {})}\n<relation id="3" version="8" user="x"/>\n</delete>`);
    for (const size of [1, 7, 64, 1 << 16]) {
      const f = read(['way/1', 'way/2', 'relation/3'], xml, size).found;
      expect([...f.keys()].sort(), `chunks of ${size}`).toEqual(['relation/3', 'way/1', 'way/2']);
      expect(f.get('way/1')).toMatchObject({ version: 5, tags: { leisure: 'park', name: "Plaça d'en Coll & Fills" } });
      expect(f.get('way/2')!.tags, 'deleted').toBeNull();
      expect(f.get('relation/3')!.tags, 'deleted').toBeNull();
    }
  });
  it('keep letters like ç and · whole when a name is cut between two chunks', () => {
    for (const size of [1, 2, 3, 5]) expect(read(['way/1'], file(`<modify>${way(1, 2, { name: 'Plaça Col·legi' })}</modify>`), size).found.get('way/1')!.tags!.name).toBe('Plaça Col·legi');
  });
  it('are refused when a file is cut off: a missing half could hold a closed playground', () => {
    const xml = file(`<modify>${way(1, 2, { name: 'A' })}</modify>`);
    expect(() => read(['way/1'], xml.slice(0, -20))).toThrow(/cut off/);
    expect(() => read(['way/1'], '')).toThrow(/cut off/);
  });
  const old = { credit: 'c', area: 'a', date: '2026-11-29', elements: [1, 2, 3].map((id) => ({ type: 'way' as const, id, tags: { leisure: 'park', name: `P${id}` } as Record<string, string>, center: { lat: 41.47 + id / 100, lon: 2.08 } })) };
  /** A corner at place `id` (or moved by some degrees), and the line that uses it: a new outline. */
  const line = (way: number, id: number, off = 0, cs = 9) => `<node id="${way * 10}" version="1" changeset="${cs}" lat="${(41.47 + id / 100 + off).toFixed(7)}" lon="2.0800000"/><way id="${way}" version="1" changeset="${cs}"><nd ref="1"/><nd ref="${way * 10}"/></way>`;
  /** One refresh: a file per day, the last one of `date`. What the site may show afterwards is onMap(). */
  const apply = async (c: Copy, bodies: string[], date: string, watch = 180) => (await applyDays(c, bodies.map((_, i) => i), date, watch, async (n, now) => read(now, file(bodies[n])))).next;
  it('change the copy: new tags, removed places, everything else stays, and the date is that of the last file', async () => {
    const next = await apply(old, [`<modify>${way(1, 3, { leisure: 'park', name: 'Nou', user: 'x', access: 'private' })}${way(1, 2, { name: 'Older' })}</modify>`, `<delete>${way(2, 9, {})}</delete>`], '2026-12-31');
    expect(next.date).toBe('2026-12-31');
    expect(onMap(next)).toEqual([{ type: 'way', id: 1, tags: { leisure: 'park', name: 'Nou', access: 'private' }, center: old.elements[0].center }, old.elements[2]]);
    expect(old.elements[0].tags.name, 'the old copy is left alone').toBe('P1');
  });
  it('a park that was only drawn again stays the same place (December 2026: Plaça de la Vila, Parc de Can Bernet)', async () => {
    const next = await apply(old, [
      `<create>${rel(50, 1, { place: 'square', name: 'Nom nou' }, [1, 80], 100)}</create><modify>${way(1, 4, {}, 100)}</modify>`, // a group around the old outline, which lost its tags
      `<create>${line(81, 2)}${rel(60, 1, { leisure: 'park', name: 'P2', wheelchair: 'yes' }, [81], 200)}</create><delete>${way(2, 7, {}, 200)}</delete>`, // removed, and made again on the same spot under the same name
      `<create>${line(82, 3, 0.02)}${rel(70, 1, { leisure: 'park', name: 'P3' }, [82])}</create><delete>${way(3, 7, {})}</delete>`, // the same name 2 km away: another park
    ], '2026-12-31');
    expect(onMap(next)).toEqual([
      { ...old.elements[0], now: 'relation/50', tags: { name: 'Nom nou', place: 'square' } },
      { ...old.elements[1], now: 'relation/60', tags: { name: 'P2', leisure: 'park', wheelchair: 'yes' } },
    ]);
    expect(followed(next)).toEqual(['relation/50', 'way/1', 'relation/60', 'way/2', 'way/3']);
    const later = await apply(next, [`<delete>${rel(60, 2, {}, [])}</delete><modify>${rel(50, 2, { place: 'square', name: 'Un altre nom' }, [1])}</modify>`], '2027-01-07');
    expect(onMap(later).map((e) => [e.id, e.tags!.name]), 'from then on the new drawing is followed').toEqual([[1, 'Un altre nom']]);
  });
  it('a playground does not turn into the park around it, and a group around a place that did not change is ignored', async () => {
    const pg = { ...old, elements: [{ ...old.elements[0], tags: { leisure: 'playground' } }, old.elements[1]] };
    const next = await apply(pg, [`<create>${rel(50, 1, { leisure: 'park', name: 'X' }, [1, 2])}</create><delete>${way(1, 4, {})}</delete>`], '2026-12-31');
    expect(onMap(next).map((e) => [e.id, e.now, e.tags])).toEqual([[2, undefined, old.elements[1].tags]]);
  });
  it('a new copy of the map keeps the places that were drawn again', () => {
    const kept: import('../../scripts/osm-changes').Copy = { ...old, elements: [{ ...old.elements[0], now: 'relation/50' }] };
    const built: typeof kept = { ...old, date: '2027-01-20', elements: [{ type: 'relation' as const, id: 50, tags: { leisure: 'park', name: 'P1' } }, { type: 'way' as const, id: 9, tags: { leisure: 'park' } }] };
    expect(adoptIds(built, kept).elements).toEqual([{ type: 'way', id: 1, now: 'relation/50', tags: { leisure: 'park', name: 'P1' } }, built.elements[1]]);
    expect(adoptIds(built, null).elements).toEqual(built.elements);
  });
  it('a new drawing that is removed or closed again, on the same day or a later one, does not keep the place (round 15 M1)', async () => {
    const again = `<create>${rel(50, 1, { leisure: 'park', name: 'P1' }, [1])}</create><delete>${way(1, 4, {})}</delete>`;
    const gone = `<delete><relation id="50" version="2" changeset="9"/></delete>`, closed = `<modify>${rel(50, 2, { 'disused:leisure': 'park', name: 'P1' }, [1])}</modify>`;
    for (const end of [gone, closed]) for (const days of [[again + end], [again, end], [again, '', '', end], ['', again, end, '']]) expect(onMap(await apply(old, days, '2027-01-06')).map((e) => e.id), days.join('|')).toEqual([2, 3]);
    const third = await apply(old, [again, gone, `<create>${rel(51, 1, { leisure: 'park', name: 'P1' }, [1])}</create>`, ''], '2027-01-06');
    expect(third.elements[0], 'drawn a third time').toMatchObject({ id: 1, now: 'relation/51' }); expect(third.elements[0].lost).toBeUndefined();
    expect(onMap(await apply(third, [`<delete><relation id="51" version="2" changeset="9"/></delete><modify>${way(1, 6, { leisure: 'park', name: 'P1' })}</modify>`], '2027-01-13'))[0], 'the edit was taken back').toEqual({ ...old.elements[0], before: ['relation/50', 'relation/51'] });
  });
  it('a new drawing that was corrected a few minutes later is still the same place (Parc de Can Bernet, 13 December 2026)', async () => {
    const next = await apply(old, [`<create>${line(90, 1, 0, 816)}</create><delete>${way(1, 26, {}, 816)}</delete><create>${rel(50, 1, { leisure: 'park', name: 'P1' }, [90], 816)}</create><modify>${rel(50, 2, { leisure: 'park', name: 'P1' }, [90], 914)}</modify>`], '2026-12-31');
    expect(onMap(next)[0]).toMatchObject({ id: 1, now: 'relation/50' });
  });
  it('a new drawing that was there some days before the old one was removed counts, also when it was in an earlier refresh', async () => {
    const group = `<create>${rel(50, 1, { leisure: 'park', name: 'Nou' }, [1])}</create>`, gone = `<delete>${way(1, 4, {})}</delete>`, away = '<delete><relation id="50" version="2" changeset="9"/></delete>';
    expect(onMap(await apply(old, [group, '', gone], '2027-01-06'))[0]).toMatchObject({ id: 1, now: 'relation/50', tags: { name: 'Nou' } });
    const week = await apply(old, [group, ''], '2027-01-06');
    expect(onMap(week)[0], 'the old one is still there').toMatchObject({ id: 1, tags: { name: 'P1' } }); expect(onMap(week)[0].now).toBeUndefined();
    expect(onMap(await apply(week, ['', gone], '2027-01-13'))[0]).toMatchObject({ id: 1, now: 'relation/50' });
    expect(onMap(await apply(week, [away, gone], '2027-01-13')).map((e) => e.id), 'and only while it exists').toEqual([2, 3]);
    const moved = await apply(old, [group + gone], '2027-01-06'), restored = `<modify>${way(1, 5, { leisure: 'park', name: 'P1' })}</modify>`;
    expect(onMap(await apply(moved, [restored, away], '2027-01-13'))[0], 'the old one was restored first').toMatchObject({ id: 1, tags: { name: 'P1' } });
    expect(onMap(await apply(moved, [restored, `<delete>${way(1, 6, {})}</delete>`, away], '2027-01-13')).map((e) => e.id)).toEqual([2, 3]);
    const twin = (off: number) => `<create>${line(90, 1, off, 8)}${rel(50, 1, { leisure: 'park', name: 'P1' }, [90], 8)}</create>`;
    for (const days of [[twin(0), gone], [gone, twin(0)], [twin(0), '', '', gone]]) expect(onMap(await apply(old, days, '2027-01-06'))[0].now, 'the same name on the same spot').toBe('relation/50');
    for (const days of [[twin(0.02), gone], [gone, twin(0.02)], [twin(0.02) + gone]]) expect(onMap(await apply(old, days, '2027-01-06')).map((e) => e.id), '2 km away').toEqual([2, 3]);
  });
  it('a library that moved is not at its old address any more, also when it is one edit with one name (round 16 M1)', async () => {
    const at = { minlat: 41.4699, maxlat: 41.4701, minlon: 2.0799, maxlon: 2.0801 }, tags = { amenity: 'library', name: 'Biblioteca' };
    const c: Copy = { ...old, elements: [{ type: 'way', id: 1, tags, center: { lat: 41.47, lon: 2.08 }, bounds: at }, { type: 'node', id: 2, tags, center: { lat: 41.48, lon: 2.08 } }] };
    const node = (id: number, v: number, lat: string, t: Record<string, string>) => `<node id="${id}" version="${v}" changeset="9" lat="${lat}" lon="2.0800000">${Object.entries(t).map(([k, x]) => `<tag k="${k}" v="${x}"/>`).join('')}</node>`;
    const shown = async (body: string) => onMap(await apply(c, [body], '2027-01-06')).map((e) => [e.id, e.now]);
    const off = `<modify>${way(1, 5, { building: 'yes' })}</modify>`;
    expect(await shown(`<modify>${node(9, 2, '41.4900000', tags)}</modify>${off}`), '2 km away').toEqual([[2, undefined]]);
    expect(await shown(`<modify>${node(9, 2, '40.0000000', tags)}</modify>${off}`), 'another town').toEqual([[2, undefined]]);
    expect(await shown(`${off}<create>${rel(50, 1, tags, [77])}</create>`), 'nobody knows where: the editor is told').toEqual([[2, undefined]]);
    expect(await shown(`<create>${node(9, 1, '41.4701000', tags)}</create>${off}`), 'now a point in the same building').toEqual([[1, 'node/9'], [2, undefined]]);
    expect(await shown(`<modify>${node(2, 2, '41.4805000', tags)}</modify>`), 'a point put 55 metres better').toEqual([[1, undefined], [2, undefined]]);
    for (const lat of ['41.4900000', '40.0000000']) expect(await shown(`<modify>${node(2, 2, lat, tags)}</modify>`), 'the point itself moved away').toEqual([[1, undefined]]);
    const both = `<modify>${way(1, 5, tags, 5)}${node(9, 2, '40.0000000', tags).replace('changeset="9"', 'changeset="5"')}</modify><modify>${way(1, 6, { building: 'yes' }, 6)}</modify>`;
    expect(await shown(both), 'two edits on one day').toEqual([[2, undefined]]);
  });
  it('a point or a line that leaves our town on the day it was also edited there is not at its old spot (round 17 M1)', async () => {
    const tags = { amenity: 'library', name: 'Biblioteca' }, c: Copy = { ...old, elements: [{ type: 'way', id: 1, tags, center: { lat: 41.47, lon: 2.08 } }, { type: 'node', id: 2, tags, center: { lat: 41.48, lon: 2.08 } }] };
    const node = (id: number, v: number, lat: string, t: Record<string, string> = tags) => `<node id="${id}" version="${v}" changeset="9" lat="${lat}" lon="2.0800000">${Object.entries(t).map(([k, x]) => `<tag k="${k}" v="${x}"/>`).join('')}</node>`;
    const off = `<modify>${way(1, 5, { building: 'yes' })}</modify>`;
    for (const size of [1, 97, 1e6]) { // in one piece, and cut between the two versions
      const shown = (body: string) => onMap(applyDay(c, read(c, file(body), size), '2027-01-06', 180)).map((e) => [e.id, e.now]);
      expect(shown(`<modify>${node(2, 2, '41.4800100')}${node(2, 3, '41.6000000')}</modify>`), 'a known point').toEqual([[1, undefined]]);
      expect(shown(`<create>${node(70, 1, '41.4700000')}</create><modify>${node(70, 2, '41.6000000')}</modify>${off}`), 'a new point').toEqual([[2, undefined]]);
      expect(shown(`<create>${node(70, 1, '41.4700000')}</create><modify>${node(70, 2, '41.6000000')}${node(70, 3, '41.4700100')}</modify>${off}`), 'there and back').toEqual([[1, 'node/70'], [2, undefined]]);
      const corner = (v: number, lat: string) => node(700, v, lat, {}), outline = `<create><way id="71" version="1" changeset="9"><nd ref="700"/>${Object.entries(tags).map(([k, x]) => `<tag k="${k}" v="${x}"/>`).join('')}</way></create>`;
      expect(shown(`<create>${corner(1, '41.4700000')}</create><modify>${corner(2, '41.6000000')}</modify>${outline}${off}`), 'the corner of a new outline').toEqual([[2, undefined]]);
      const border = (v: number, nd: number, edit: number) => `<way id="72" version="${v}" changeset="${edit}"><nd ref="${nd}"/></way>`;
      expect(shown(`<create>${corner(1, '41.4700000')}</create><create>${border(1, 700, 9)}</create><modify>${border(2, 999, 10)}</modify>${off}<create>${rel(50, 1, tags, [72])}</create>`), 'the border of a group, drawn elsewhere later that day').toEqual([[2, undefined]]);
    }
  });
  it('keep no number of an edit: it leads to the name of a person (m4)', async () => {
    const next = await apply(old, [`<create>${line(90, 1, 0, 8161)}${rel(50, 1, { leisure: 'park', name: 'P1' }, [90], 8162)}</create><delete>${way(2, 4, {}, 8163)}</delete>`, ''], '2027-01-06');
    expect(next.elements[0].near, 'there is something to remember').toBeDefined(); expect(next.elements[1].lost).toBeDefined();
    expect(JSON.stringify(next)).not.toMatch(/816[123]/);
  });
  it('the days after a new drawing are read again with it, every day counts once, and side by side gives the same as one by one', async () => {
    const bodies = ['', `<create>${rel(50, 1, { leisure: 'park', name: 'P1' }, [1])}</create><delete>${way(1, 4, {})}</delete>`, `<delete>${way(2, 5, {})}</delete>`, `<modify>${rel(50, 2, { leisure: 'park', name: 'Nou' }, [1])}</modify>`, ''], asked: number[] = [];
    const { next, changed } = await applyDays(old, [0, 1, 2, 3, 4], '2027-01-06', 180, async (n, c) => { asked.push(n); await new Promise((r) => setTimeout(r, (5 - n) * 3)); return read(c, file(bodies[n])); });
    expect(asked.sort()).toEqual([0, 1, 2, 2, 3, 3, 4, 4]); expect(changed).toBe(3); expect(next.date).toBe('2027-01-06');
    let one: Copy = old; for (const [i, b] of bodies.entries()) one = applyDay(one, read(one, file(b)), `2027-01-0${i + 2}`, 180);
    expect(next).toEqual(one);
    expect(onMap(next).map((e) => e.tags!.name)).toEqual(['Nou', 'P3']);
    expect(next.elements[1].lost!.on, 'the day of its own file').toBe('2027-01-04');
  });
  it('a lost place is watched for some months: restored it comes back, and then nobody looks for it any more (m3)', async () => {
    const lost = await apply(old, [`<delete>${way(1, 4, {})}</delete>`], '2027-01-06', 30);
    expect(onMap(await apply(lost, [`<modify>${way(1, 5, { leisure: 'park', name: 'P1' })}</modify>`], '2027-01-20', 30))).toEqual(old.elements);
    expect((await apply(lost, [''], '2027-02-05', 30)).elements).toHaveLength(3);
    expect((await apply(lost, [''], '2027-02-06', 30)).elements).toHaveLength(2);
  });
  it('a new copy that is some weeks old does not forget what happened since (round 16 m1)', async () => {
    const built: Copy = { ...old, date: '2027-01-05', elements: [old.elements[1], old.elements[2]] }; // place 1 was off the map that day
    const back = startFrom(built, startFrom(old, old)), day8 = `<modify>${way(1, 6, { leisure: 'park', name: 'P1' })}</modify>`;
    expect(onMap(back).map((e) => e.id)).toEqual([2, 3]);
    expect(onMap(await apply(back, ['', day8, ''], '2027-01-09')).map((e) => e.id).sort(), 'restored since').toEqual([1, 2, 3]);
    const twice: Copy = { ...old, elements: [{ ...old.elements[0], now: 'relation/60', before: ['relation/50'] }] }, rel50 = { type: 'relation' as const, id: 50, tags: { leisure: 'park', name: 'P1' } };
    expect(adoptIds({ ...built, elements: [rel50] }, twice).elements, 'drawn again twice').toMatchObject([{ type: 'way', id: 1, now: 'relation/50' }]);
    const rel60 = { ...rel50, id: 60 }, all = adoptIds({ ...built, elements: [old.elements[0], rel50, rel60] }, twice).elements;
    expect(all.map((e) => [e.type, e.id, e.now, e.near?.map((n) => n.key)]), 'one place, whatever is still drawn').toEqual([['way', 1, 'relation/60', ['way/1', 'relation/50']]]);
  });
  describe('a new copy where a place is far from where it was (round 17 M2)', () => {
    const at = (key: string, lat: number, half = 0.0001): Copy['elements'][0] => ({ type: key.split('/')[0] as 'way', id: Number(key.split('/')[1]), tags: { leisure: 'park', name: 'P1' }, center: { lat, lon: 2.08 }, bounds: { minlat: lat - half, maxlat: lat + half, minlon: 2.0799, maxlon: 2.0801 } });
    const copyOf = (date: string, ...elements: Copy['elements']): Copy => ({ ...old, date, elements }), ids = (c: Copy) => onMap(c).map((e) => [`${e.type}/${e.id}`, e.now]);
    const first = startFrom(copyOf('2026-11-29', at('way/1', 41.47)), null), far = copyOf('2027-01-10', at('way/1', 41.45));
    it('it goes off once, so that its old position leaves the site, and is there again the next time', () => {
      const now = startFrom(far, first);
      expect(ids(now)).toEqual([]); expect(now.elements[0]).toMatchObject({ id: 1, moved: true, center: { lat: 41.45 } });
      expect(ids(startFrom(far, now))).toEqual([['way/1', undefined]]);
      expect(ids(startFrom(copyOf('2027-02-10', at('way/1', 41.45)), now)), 'also when the next copy comes first').toEqual([['way/1', undefined]]);
    });
    it('it stays off while the days are not all read: the site did not hear of it yet', async () => {
      const half: Copy = { ...(await apply(startFrom(far, first), [''], '2027-01-12')), partial: true };
      const on = startFrom(far, half);
      expect(ids(on)).toEqual([]); expect(on.partial).toBeUndefined();
      expect(ids(startFrom(copyOf('2027-01-11', at('way/1', 41.45)), half)), 'nor with another copy').toEqual([]);
      expect(ids(startFrom(far, on))).toEqual([['way/1', undefined]]);
    });
    it('a better outline around the same spot is no move, but many small moves are one', () => {
      expect(ids(startFrom(copyOf('2027-01-10', at('way/1', 41.4705)), first)), '55 metres').toEqual([['way/1', undefined]]);
      expect(ids(startFrom(copyOf('2027-01-10', at('way/1', 41.475, 0.006)), first)), 'the park became much larger').toEqual([['way/1', undefined]]);
      let c = first; const seen = [1, 2, 3, 4].map((n) => { c = startFrom(copyOf(`2027-0${n}-10`, at('way/1', 41.47 + n * 0.0006)), c); return ids(c).length; });
      expect(seen, '67 metres each time; off once, and then shown where it is').toEqual([1, 0, 1, 1]);
    });
    it('a daily change counts from where the site shows it, not from the last copy', async () => {
      const point = (lat: number) => ({ type: 'node' as const, id: 5, tags: { amenity: 'library', name: 'L' }, center: { lat, lon: 2.08 } });
      const c = startFrom(copyOf('2027-01-10', point(41.4707)), startFrom(copyOf('2026-11-29', point(41.47)), null));
      const put = async (lat: string) => ids(await apply(c, [`<modify><node id="5" version="3" changeset="9" lat="${lat}" lon="2.0800000"><tag k="amenity" v="library"/><tag k="name" v="L"/></node></modify>`], '2027-01-12'));
      expect(await put('41.4709000'), '100 metres from there').toEqual([['node/5', undefined]]);
      expect(await put('41.4714000'), '155 metres from there').toEqual([]);
    });
    it('of several drawings the one on the spot counts, and the far one is not kept to take over', async () => {
      const kept: Copy = { ...first, elements: [{ ...at('way/1', 41.47), now: 'relation/50' }] };
      const own = startFrom(copyOf('2027-01-10', at('way/1', 41.47), at('relation/50', 41.45)), kept);
      expect(ids(own)).toEqual([['way/1', undefined], ['relation/50', undefined]]); expect(own.elements[0].near).toBeUndefined();
      expect(ids(await apply(own, [`<delete>${way(1, 9, {})}</delete>`], '2027-01-12'))).toEqual([['relation/50', undefined]]);
      const group = startFrom(copyOf('2027-01-10', at('way/1', 41.45), at('relation/50', 41.47)), kept);
      expect(ids(group), 'never two places with one number').toEqual([['way/1', 'relation/50']]);
    });
  });
  it('a file that cannot be read stops the days there: what was read before is kept (m3)', async () => {
    const bodies = [`<delete>${way(1, 4, {})}</delete>`, '', 'x', `<delete>${way(2, 4, {})}</delete>`];
    const r = await applyDays(old, [0, 1, 2, 3], '2027-01-06', 180, async (n, c) => { if (bodies[n] === 'x') throw new Error('broken'); return read(c, file(bodies[n])); });
    expect([r.left, r.error?.message, r.next.date, onMap(r.next).map((e) => e.id)]).toEqual([2, 'broken', '2027-01-04', [2, 3]]);
  });
  describe('a playground without a name', () => {
    const pg = (id: number, lat = 41.47, lon = 2.08) => ({ type: 'way' as const, id, tags: { leisure: 'playground' } as Record<string, string>, center: { lat, lon }, bounds: { minlat: lat - 0.0001, maxlat: lat + 0.0001, minlon: lon - 0.0001, maxlon: lon + 0.0001 } });
    const c: Copy = { credit: 'c', area: 'a', date: '2026-11-29', elements: [pg(1), pg(2, 41.4702), { ...pg(3), tags: { leisure: 'park', name: 'Gran' }, bounds: { minlat: 41, maxlat: 42, minlon: 2, maxlon: 3 } }, { ...pg(4), tags: { place: 'square', name: 'Petita' } }] };
    const node = (id: number, lat: number, lon: number) => `<node id="${id}" version="1" timestamp="2026-12-30T10:00:00Z" uid="1" user="x" changeset="9" lat="${lat.toFixed(7)}" lon="${lon.toFixed(7)}"/>`;
    const drawn = (id: number, lat: number, lon = 2.08, tags: Record<string, string> = { leisure: 'playground' }) => `<create>${node(id * 10, lat, lon)}${node(id * 10 + 1, lat + 0.00005, lon)}<way id="${id}" version="1" changeset="9"><nd ref="${id * 10}"/><nd ref="${id * 10 + 1}"/>${Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('')}</way></create>`;
    const gone = `<delete>${way(1, 4, {})}</delete>`;
    it('is found again on the same spot, also days later, and in small pieces', async () => {
      expect(onMap(await apply(c, [gone + drawn(70, 41.47)], '2027-01-06'))[0]).toMatchObject({ id: 1, now: 'way/70' });
      expect(onMap(await apply(c, [gone, '', drawn(70, 41.47)], '2027-01-06'))[0]).toMatchObject({ id: 1, now: 'way/70' });
      for (const size of [1, 40, 333]) expect(read(c, file(gone + drawn(70, 41.47)), size).drawn.get('way/70')!.at).toEqual([[41.47, 2.08], [41.47005, 2.08]]);
    });
    it('only points in our town are remembered: a file has millions', () => {
      const small = { ...c, elements: [...c.elements.slice(0, 2), ...Array.from({ length: 40 }, (_, i) => pg(100 + i))] }; // no park of a hundred kilometres
      expect(read(small, file(drawn(70, 41.47) + drawn(71, 41.9) + drawn(72, 41.47, 2.5) + drawn(73, 45))).drawn.size).toBe(1);
    });
    it('but not elsewhere, not as something else, and not as the playground next door', async () => {
      for (const other of [drawn(70, 41.48), drawn(70, 41.47, 2.09), drawn(70, -41.47), drawn(70, 41.47, 2.08, { leisure: 'park', name: 'X' })]) expect(onMap(await apply(c, [gone + other], '2027-01-06')).map((e) => e.id)).toEqual([2, 3, 4]);
      const next = await apply(c, [`${gone}<modify>${node(20, 41.4701, 2.08)}<way id="2" version="3" changeset="9"><nd ref="20"/><tag k="leisure" v="playground"/></way></modify>`], '2027-01-06');
      expect(onMap(next).map((e) => [e.id, e.now])).toEqual([[2, undefined], [3, undefined], [4, undefined]]);
      const both = await apply(c, [`${gone}<delete>${way(2, 4, {})}</delete>${drawn(70, 41.4701)}`], '2027-01-06');
      expect(onMap(both).filter((e) => e.now), 'one new playground is one place, not two').toHaveLength(1);
    });
    it('is called by the smallest park or square around it', () => {
      expect(called(c.elements[0], c)).toBe('the playground in Petita');
      expect(called(pg(9, 41.6), c)).toBe('the playground in Gran');
      expect(called(pg(9, 45), c)).toBe('a playground without a name');
      expect(called({ ...pg(9), tags: { name: 'Tirolina' } }, c)).toBe('Tirolina');
    });
  });
  it('the copy in the store goes on until another one is checked in; that one keeps the lost places in mind (m1)', () => {
    const kept: Copy = { ...old, date: '2027-01-06', elements: [old.elements[0], { ...old.elements[1], lost: { on: '2027-01-02' } }] };
    const going = startFrom(old, kept); // the live copy was written before the copies remembered where they came from
    expect(going).toEqual({ ...kept, from: expect.stringMatching(/^2026-11-29 \w+$/) });
    expect(startFrom(old, going)).toEqual(going);
    const built = { ...old, date: '2026-12-28', elements: [old.elements[0], { ...old.elements[2], id: 9 }] }, now = startFrom(built, going);
    expect([now.date, now.from!.slice(0, 10), now.elements.map((e) => [e.id, !!e.lost])]).toEqual(['2026-12-28', '2026-12-28', [[1, false], [9, false], [2, true]]]);
    expect(startFrom(old, now), 'an older version is live again: no step back').toEqual(now);
    expect(startFrom({ ...old, elements: old.elements.slice(1) }, going).elements.map((e) => [e.id, !!e.lost]), 'the same day, made again').toEqual([[2, false], [3, false], [1, true]]);
    expect(startFrom(old, null)).toEqual({ ...old, from: going.from });
  });
  it('are read from the day of the copy on, without a gap, and never from a service that stands still', () => {
    const state = 'sequenceNumber=5223\ntimestamp=2026-12-31T00\\:00\\:00Z\n';
    expect(daysToRead(state, '2026-12-28', '2026-12-31')).toEqual({ date: '2026-12-31', files: [5220, 5221, 5222, 5223], first: '2026-12-28' }); // the first day twice: harmless, a gap is not
    expect(daysToRead(state, '2026-12-31', '2026-12-31').files).toEqual([5223]);
    expect(() => daysToRead(state, '2026-12-28', '2027-01-04'), 'stands still').toThrow(/old/);
    expect(() => daysToRead(state, '2026-09-01', '2026-12-31'), 'hundreds of files').toThrow(/new copy/);
    expect(() => daysToRead(state, '2027-01-02', '2026-12-31')).toThrow();
    expect(() => daysToRead('<html>', '2026-12-28', '2026-12-31')).toThrow(/state/);
  });
});

describe('the places on the site', () => {
  let asked = 0;
  const real = globalThis.fetch;
  const server = http.createServer((_, res) => { asked++; res.statusCode = 406; res.end(); }); // what the live service says to our servers
  let url = '';
  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, r));
    url = `http://localhost:${(server.address() as AddressInfo).port}/api/interpreter`;
    writeFileSync(process.env.KIDDU_SOURCES_PATH!, JSON.stringify({ areas: { 'sant-cugat': [{ id: 'osm', type: 'overpass', url, enabled: true, refresh_days: 7 }] } }));
  });
  afterAll(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
  afterEach(() => { globalThis.fetch = real; });
  beforeEach(async () => { for (const k of await store().list('')) await store().del(k); asked = 0; });
  const site = (now: string) => runPipeline({ area: 'sant-cugat', ai: false, tidy: true, now, types: ['overpass'] });
  const here = async (now: string, c = copy) => { globalThis.fetch = answerWith(real, url, c); try { return await site(now); } finally { globalThis.fetch = real; } };
  const dates = async () => [...new Set((await listItems()).map((i) => i.lastChecked))];

  it('stay fresh after a reading from here, and the site neither goes back to its old copy nor asks again', async () => {
    await site('2026-12-31T05:23');
    const n = (await listItems()).length;
    expect(await dates(), 'the problem: a month old, and hidden after 90 days').toEqual(['2026-11-29']);
    expect(asked).toBeGreaterThan(0);
    const r = await here('2026-12-31T16:00', { ...copy, date: '2026-12-31' });
    expect(r.sources[0]).toMatchObject({ status: 'ok' });
    expect(await dates()).toEqual(['2026-12-31']);
    asked = 0;
    for (const d of ['2027-01-01', '2027-01-06']) expect((await site(`${d}T05:23`)).sources[0].status).toBe('not-due');
    expect(asked, 'the service that refuses us is left in peace').toBe(0);
    expect((await site('2027-01-07T05:23')).sources[0].status, 'nobody refreshed them: the dashboard says so').toBe('error');
    expect(await dates()).toEqual(['2026-12-31']);
    expect(await listItems()).toHaveLength(n);
  });
  it('a playground that was removed from the map goes off, the others stay', async () => {
    await here('2026-12-31T16:00');
    const before = (await listItems()).map((i) => i.title.ca);
    expect(before).toContain('Tirolina del Parc Central');
    await here('2027-01-06T06:52', applyDay(copy, read(copy, file('<delete><way id="1290521842" version="99" changeset="1"/></delete>')), '2027-01-06', 180)); // too early for the site's own rule
    expect((await listItems()).map((i) => i.title.ca), 'not due yet').toHaveLength(before.length);
    await here('2027-01-07T06:52', applyDay(copy, read(copy, file('<delete><way id="1290521842" version="99" changeset="1"/></delete>')), '2027-01-07', 180));
    expect((await listItems()).map((i) => i.title.ca).sort()).toEqual(before.filter((x) => x !== 'Tirolina del Parc Central').sort());
  });
  it('only questions to the map service are answered from the copy', async () => {
    const seen: string[] = [], f = answerWith((async (u: string) => { seen.push(String(u)); return new Response('real'); }) as typeof fetch, 'https://overpass-api.de/api/interpreter', copy);
    expect(await (await f('https://api.netlify.com/x')).text()).toBe('real');
    expect((await f('https://overpass-api.de/robots.txt')).status).toBe(404);
    expect((await (await f('https://overpass-api.de/api/interpreter?data=x')).json()).elements).toHaveLength(copy.elements.length);
    expect(seen).toEqual(['https://api.netlify.com/x']);
  });
});
