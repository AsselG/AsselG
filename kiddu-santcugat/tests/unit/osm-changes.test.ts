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

const { ChangeReader, adoptIds, applyChanges, answerWith, daysToRead, followed } = await import('../../scripts/osm-changes');
const { runPipeline } = await import('../../pipeline/run');
const { listItems } = await import('../../lib/gathering');
const { store } = await import('../../lib/store');
const copy = (await import('../../data/osm-extract.json')).default as unknown as import('../../scripts/osm-changes').Copy;

const way = (id: number, version: number, tags: Record<string, string>, cs = 9) => `<way id="${id}" version="${version}" timestamp="2026-12-30T10:00:00Z" uid="1" user="a &gt; &quot;b&quot;" changeset="${cs}">\n<nd ref="1"/>\n${Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('\n')}\n</way>`;
const rel = (id: number, version: number, tags: Record<string, string>, members: number[], cs = 9) => `<relation id="${id}" version="${version}" changeset="${cs}">\n${members.map((m) => `<member type="way" ref="${m}" role="outer"/>`).join('\n')}\n${Object.entries(tags).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('\n')}\n</relation>`;
const file = (body: string) => `<?xml version='1.0' encoding='UTF-8'?>\n<osmChange version="0.6">\n${body}\n</osmChange>\n`;
const read = (ids: string[], xml: string, size = 1 << 16) => {
  const r = new ChangeReader(new Set(ids)), raw = Buffer.from(xml, 'utf8').toString('latin1');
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
  const old = { credit: 'c', area: 'a', date: '2026-11-29', elements: [1, 2, 3].map((id) => ({ type: 'way' as const, id, tags: { leisure: 'park', name: `P${id}` } as Record<string, string>, center: { lat: 1, lon: 2 } })) };
  const day = (body: string, c: Parameters<typeof followed>[0] = old) => read(followed(c), file(body));
  it('change the copy: new tags, removed places, everything else stays, and the date is that of the last file', () => {
    const next = applyChanges(old, [day(`<modify>${way(1, 3, { leisure: 'park', name: 'Nou', user: 'x', access: 'private' })}</modify>`), day(`<modify>${way(1, 2, { name: 'Older' })}</modify><delete>${way(2, 9, {})}</delete>`)], '2026-12-31');
    expect(next.date).toBe('2026-12-31');
    expect(next.elements).toEqual([{ type: 'way', id: 1, tags: { leisure: 'park', name: 'Nou', access: 'private' }, center: { lat: 1, lon: 2 } }, old.elements[2]]);
    expect(old.elements[0].tags.name, 'the old copy is left alone').toBe('P1');
  });
  it('a park that was only drawn again stays the same place (December 2026: Plaça de la Vila, Parc de Can Bernet)', () => {
    const next = applyChanges(old, [
      day(`<create>${rel(50, 1, { place: 'square', name: 'Nom nou' }, [1, 80], 100)}</create><modify>${way(1, 4, {}, 100)}</modify>`), // a group around the old outline, which lost its tags
      day(`<create>${rel(60, 1, { leisure: 'park', name: 'P2', wheelchair: 'yes' }, [81], 200)}</create><delete>${way(2, 7, {}, 200)}</delete>`), // removed, and made again in the same edit under the same name
      day(`<create>${rel(70, 1, { leisure: 'park', name: 'P3' }, [82], 301)}</create><delete>${way(3, 7, {}, 300)}</delete>`), // the same name in somebody else's edit: another town's park
    ], '2026-12-31');
    expect(next.elements).toEqual([
      { ...old.elements[0], now: 'relation/50', tags: { name: 'Nom nou', place: 'square' } },
      { ...old.elements[1], now: 'relation/60', tags: { name: 'P2', leisure: 'park', wheelchair: 'yes' } },
    ]);
    expect(followed(next)).toEqual(['relation/50', 'relation/60']);
    const later = applyChanges(next, [day(`<delete>${rel(60, 2, {}, [])}</delete><modify>${rel(50, 2, { place: 'square', name: 'Un altre nom' }, [1])}</modify>`, next)], '2027-01-07');
    expect(later.elements.map((e) => [e.id, e.tags!.name]), 'from then on the new drawing is followed').toEqual([[1, 'Un altre nom']]);
  });
  it('a playground does not turn into the park around it, and a group around a place that did not change is ignored', () => {
    const pg = { ...old, elements: [{ ...old.elements[0], tags: { leisure: 'playground' } }, old.elements[1]] };
    const next = applyChanges(pg, [day(`<create>${rel(50, 1, { leisure: 'park', name: 'X' }, [1, 2])}</create><delete>${way(1, 4, {})}</delete>`, pg)], '2026-12-31');
    expect(next.elements).toEqual([old.elements[1]]);
  });
  it('a new copy of the map keeps the places that were drawn again', () => {
    const kept: import('../../scripts/osm-changes').Copy = { ...old, elements: [{ ...old.elements[0], now: 'relation/50' }] };
    const built: typeof kept = { ...old, date: '2027-01-20', elements: [{ type: 'relation' as const, id: 50, tags: { leisure: 'park', name: 'P1' } }, { type: 'way' as const, id: 9, tags: { leisure: 'park' } }] };
    expect(adoptIds(built, kept).elements).toEqual([{ type: 'way', id: 1, now: 'relation/50', tags: { leisure: 'park', name: 'P1' } }, built.elements[1]]);
    expect(adoptIds(built, null)).toEqual(built);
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
    await here('2027-01-06T06:52', applyChanges(copy, [read(followed(copy), file('<delete><way id="1290521842" version="99" changeset="1"/></delete>'))], '2027-01-06')); // too early for the site's own rule
    expect((await listItems()).map((i) => i.title.ca), 'not due yet').toHaveLength(before.length);
    await here('2027-01-07T06:52', applyChanges(copy, [read(followed(copy), file('<delete><way id="1290521842" version="99" changeset="1"/></delete>'))], '2027-01-07'));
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
