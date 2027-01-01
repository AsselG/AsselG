import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

/** scripts/read-places.mts itself, on several mornings, with made-up change files. Every other host is refused, so nothing live can be reached. */
const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-read-places-')), here = process.cwd();
for (const k of ['KIDDU_BLOBS_SITE_ID', 'KIDDU_BLOBS_TOKEN', 'KIDDU_SOURCES_PATH', 'KIDDU_SITE_OVERRIDES']) delete process.env[k];
process.env.KIDDU_STORE_DIR = path.join(dir, 'store');
process.env.KIDDU_TEST_HOOKS = '1';
const { differences, firstText, listDrafts, listItems, publishDraft, reviewDraft, seenOf } = await import('../../lib/gathering');
const { loadPlaces, placeAt } = await import('../../lib/places');
const { store } = await import('../../lib/store');
type Copy = import('../../scripts/osm-changes').Copy;
const map = JSON.parse(readFileSync('data/osm-extract.json', 'utf8')) as Copy;

const files = path.join(dir, 'files'), shim = path.join(dir, 'shim.mjs'), live = path.join(dir, 'live');
writeFileSync(shim, `import fs from 'node:fs';
let late = 0; const clock = performance.now.bind(performance); performance.now = () => clock() + late; // every file takes SLOW ms
globalThis.fetch = async (i) => { late += Number(process.env.SLOW ?? 0); const u = new URL(i instanceof Request ? i.url : String(i)); if (!u.hostname.startsWith('osm-planet')) throw new Error('refused ' + u.hostname);
if (!u.pathname.endsWith('state.txt') && fs.existsSync('${files}/break-soon')) { fs.rmSync('${files}/break-soon'); return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([31, 139, 8, 0])); setTimeout(() => c.error(new Error('other side closed')), 20); } })); }
const f = '${files}/' + (u.pathname.endsWith('state.txt') ? 'state.txt' : Number(u.pathname.split('/day/')[1].replace(/\\D/g, ''))); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };`);
// The folder of "the version that is live": this code, with a map copy the tests can change.
mkdirSync(path.join(live, 'data'), { recursive: true });
for (const x of ['lib', 'pipeline', 'config', 'node_modules', 'package.json', 'tsconfig.json']) symlinkSync(path.join(here, x), path.join(live, x));
cpSync('data', path.join(live, 'data'), { recursive: true });

const SEQ = 5223, dayOf = (n: number) => new Date(Date.parse('2026-12-31T00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
/** Change files up to `last` days after 31 December; the ones without news are empty. */
const publishFiles = (last: number, news: Record<number, string> = {}) => {
  mkdirSync(files, { recursive: true });
  for (let n = -40; n <= last; n++) writeFileSync(path.join(files, String(SEQ + n)), gzipSync(`<osmChange version="0.6">\n${news[n] ?? ''}\n</osmChange>`, { level: 1 }));
  writeFileSync(path.join(files, 'state.txt'), `sequenceNumber=${SEQ + last}\ntimestamp=${dayOf(last)}T00\\:00\\:00Z\n`);
};
const run = (day: number, slow = 0) => new Promise<{ out: string; code: number }>((done) => {
  const env = { ...process.env, NODE_NO_WARNINGS: '1', NODE_OPTIONS: `--import file://${shim}`, KIDDU_NOW: `${dayOf(day)}T06:52`, SLOW: String(slow) } as NodeJS.ProcessEnv;
  execFile(path.join(here, 'node_modules/.bin/tsx'), ['--conditions=react-server', path.join(here, 'scripts/read-places.mts')], { cwd: live, env }, (e, out) => done({ out: out.trim(), code: e ? Number(e.code) : 0 }));
});
const shown = async () => new Map((await listItems()).map((i) => [i.title.ca!, i.lastChecked]));
const known = (name: string) => map.elements.find((e) => e.tags?.name === name && e.tags.leisure === 'playground')!;
const gone = (type: string, id: number, edit = 2) => `<delete><${type} id="${id}" version="900" changeset="${edit}"/></delete>`;
const group = (id: number, member: number, tags: string, version = 1) => `<relation id="${id}" version="${version}" changeset="2"><member type="way" ref="${member}" role="outer"/>${tags}</relation>`;
const tag = (k: string, v: string) => `<tag k="${k}" v="${v}"/>`;
const A = 'Plaça del Baixador', B = 'Tirolina del Parc Central', T = 60_000;

beforeEach(async () => {
  rmSync(files, { recursive: true, force: true });
  for (const k of await store().list('')) await store().del(k);
  writeFileSync(path.join(live, 'data/osm-extract.json'), JSON.stringify(map));
  publishFiles(0);
  expect((await run(0)).out).toMatch(/^PLACES: refreshed with the map of 2026-12-31/);
  for (const d of await listDrafts('pending')) await publishDraft(d, 'editor', '2026-12-31T18:00');
  expect((await shown()).size).toBe(19);
}, T);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the weekly refresh of the places', () => {
  it('does not keep a place whose new drawing was removed, or closed, in the same week (round 15 M1)', async () => {
    const again = (id: number, name: string) => `${gone('way', known(name).id)}<create>${group(id, known(name).id, tag('leisure', 'playground') + tag('name', name))}</create>`;
    publishFiles(6, { 1: again(999001, A) + again(999002, B).replaceAll('changeset="2"', 'changeset="3"'), 3: gone('relation', 999001), 4: `<modify>${group(999002, known(B).id, tag('disused:leisure', 'playground') + tag('name', B), 2)}</modify>` });
    const r = await run(6), now = await shown();
    expect([now.has(A), now.has(B)], 'families would go to a playground that is gone').toEqual([false, false]);
    expect(r.out, 'and the message names them').toMatch(new RegExp(`${A}.*${B}|${B}.*${A}`));
    expect(now.size).toBe(17);
  }, T);
  it('takes a new copy of the map, so that new playgrounds reach the queue (m1)', async () => {
    const built = { ...map, date: '2026-12-20', elements: [...map.elements, { type: 'way', id: 424242, tags: { leisure: 'playground', name: 'Parc Nou de Prova' }, center: { lat: 41.45, lon: 2.05 }, bounds: { minlat: 41.4499, maxlat: 41.4501, minlon: 2.0499, maxlon: 2.0501 } }] };
    writeFileSync(path.join(live, 'data/osm-extract.json'), JSON.stringify(built));
    publishFiles(6, { [-5]: gone('way', known(B).id) }); // since that copy
    await run(6);
    expect((await listDrafts('pending')).map((d) => d.item.title.ca)).toEqual(['Parc Nou de Prova']);
    expect((await shown()).has(B), 'the changes since the new copy count too').toBe(false);
    expect((await shown()).size).toBe(18);
  }, T);
  it('tries again the next morning when nearly everything was missing (m2)', async () => {
    const vandal = map.elements.filter((e) => e.tags?.leisure === 'playground').map((e) => gone(e.type, e.id)).join('\n');
    publishFiles(6, { 5: vandal });
    const first = await run(6);
    expect(first).toMatchObject({ code: 1 }); expect(first.out).toMatch(/NOT refreshed.*suddenly missing/);
    expect((await shown()).size).toBe(19);
    publishFiles(7, { 5: vandal, 7: `<create>${map.elements.filter((e) => e.tags?.leisure === 'playground').map((e) => `<${e.type} id="${e.id}" version="901" changeset="5">${Object.entries(e.tags!).map(([k, v]) => tag(k, v.replace(/&/g, '&amp;'))).join('')}</${e.type}>`).join('\n')}</create>` });
    const second = await run(7);
    expect(second.out).toMatch(/^PLACES: refreshed with the map of 2027-01-07/);
    expect([...(await shown()).values()].every((x) => x === '2027-01-07')).toBe(true);
    expect((await run(8)).out).toMatch(/^PLACES: fresh, read on 2027-01-07/);
  }, T);
  it('finds a playground again that was drawn anew without a name, or restored weeks later; a removed one is named by its park (m3)', async () => {
    const one = map.elements.find((e) => e.type === 'way' && e.tags?.leisure === 'playground' && !e.tags.name && inPark(e, "Plaça de l'U d'Octubre"))!, c = one.center as { lat: number; lon: number };
    const nodes = [0, 1, 2].map((i) => `<node id="${7000 + i}" version="1" changeset="9" lat="${(c.lat + i * 0.00001).toFixed(7)}" lon="${c.lon}"/>`).join('\n');
    publishFiles(6, { 2: `<create>${nodes}</create>${gone('way', one.id, 9)}<create><way id="999003" version="1" changeset="9"><nd ref="7000"/><nd ref="7001"/><nd ref="7002"/>${tag('leisure', 'playground')}</way></create>${gone('way', known(B).id)}` });
    await run(6);
    expect((await shown()).has("Plaça de l'U d'Octubre"), 'drawn anew').toBe(true);
    expect((await shown()).has(B)).toBe(false);
    publishFiles(12, { 8: gone('way', 999003), 9: `<modify><way id="${known(B).id}" version="901" changeset="4">${tag('leisure', 'playground')}${tag('name', B)}</way></modify>` });
    const r = await run(12);
    expect(r.out, 'the place, not "a playground without a name"').toContain("Plaça de l'U d'Octubre");
    expect((await shown()).has("Plaça de l'U d'Octubre")).toBe(false);
    expect((await listDrafts('pending')).map((d) => d.item.title.ca), 'restored: the editor decides').toEqual([B]);
  }, T);
  it('goes on the next morning where it stopped, when there is too much to read in one go', async () => {
    publishFiles(20, { 2: gone('way', known(A).id), 18: gone('way', known(B).id) });
    const first = await run(20, 30_000), before = await shown();
    expect(first.code).toBe(1); expect(first.out).toMatch(/^PLACES: NOT refreshed \(.*days.*tried again tomorrow/);
    expect(first.out, 'what it already knows is said, because tomorrow it is no news').toContain(A);
    expect(before.size, 'the site gets the places only when all days are read').toBe(19);
    publishFiles(21, { 2: gone('way', known(A).id), 18: gone('way', known(B).id) });
    const second = await run(21, 10_000);
    expect(second.out).toMatch(/^PLACES: refreshed with the map of 2027-01-21/);
    const now = await shown(); expect([now.has(A), now.has(B), now.size]).toEqual([false, false, 17]);
  }, T);
  it('reads a file again when the connection breaks in the middle', async () => {
    publishFiles(6, { 3: gone('way', known(B).id) }); writeFileSync(path.join(files, 'break-soon'), '');
    const r = await run(6);
    expect(r.out).toMatch(/^PLACES: refreshed/); expect((await shown()).has(B)).toBe(false);
  }, T);
  it('changes nothing on the site when a file is missing, keeps the days before it, and goes on there the next morning (round 16 m3)', async () => {
    const news = { 1: gone('way', known(A).id), 5: gone('way', known(B).id) };
    publishFiles(6, news); rmSync(path.join(files, String(SEQ + 4)));
    const site = async () => JSON.stringify(await Promise.all((await store().list('')).filter((k) => !/^(run|osmcopy):/.test(k)).sort().map((k) => store().get(k))));
    const was = await site(), r = await run(6);
    expect(r.code).toBe(1); expect(r.out).toMatch(/^PLACES: NOT refreshed \(.*404.*tried again tomorrow/); expect(r.out).toContain(A);
    expect(await site()).toBe(was);
    publishFiles(7, news); for (const n of [0, 1, 2]) rmSync(path.join(files, String(SEQ + n))); // not needed any more
    expect((await run(7)).out).toMatch(/^PLACES: refreshed/);
    const now = await shown(); expect([now.has(A), now.has(B), now.size]).toEqual([false, false, 17]);
  }, T);
  it('a library that moved goes off and is named, and so is a place that a new copy of the map does not have (round 16 M1, m1)', async () => {
    const lib = map.elements.find((e) => e.tags?.amenity === 'library')!, name = lib.tags!.name;
    publishFiles(6, { 2: `<modify><node id="31" version="2" changeset="2" lat="41.4500000" lon="2.0500000">${tag('amenity', 'library')}${tag('name', name)}</node><${lib.type} id="${lib.id}" version="900" changeset="2">${tag('building', 'yes')}</${lib.type}></modify>` });
    const r = await run(6); expect((await shown()).has(name)).toBe(false); expect(r.out).toContain(`"removedFromMap":["${name}"]`);
    writeFileSync(path.join(live, 'data/osm-extract.json'), JSON.stringify({ ...map, date: '2027-01-05', elements: map.elements.filter((e) => e !== lib && e !== known(A)) }));
    publishFiles(12); const next = await run(12);
    expect((await shown()).has(A)).toBe(false); expect(next.out).toContain(`"removedFromMap":["${A}"]`);
  }, T);
  it('a place that a new copy of the map has somewhere else leaves its old position, is named, and waits for the editor at the new one (round 17 M2)', async () => {
    const lib = map.elements.find((e) => e.tags?.amenity === 'library')!, name = lib.tags!.name, c = lib.center as { lat: number; lon: number }, lat = Number((c.lat - 0.018).toFixed(6));
    const there = { ...lib, center: { lat, lon: c.lon }, bounds: { minlat: lat - 0.0001, maxlat: lat + 0.0001, minlon: c.lon - 0.0001, maxlon: c.lon + 0.0001 } };
    writeFileSync(path.join(live, 'data/osm-extract.json'), JSON.stringify({ ...map, date: '2026-12-20', elements: map.elements.map((e) => (e === lib ? there : e)) }));
    publishFiles(6); rmSync(path.join(files, String(SEQ + 4)));
    const half = await run(6); expect(half.code).toBe(1); expect(half.out, 'named the first time it is known').toContain(`"removedFromMap":["${name} (`);
    expect((await shown()).has(name), 'the site waits until all days are read').toBe(true);
    publishFiles(7); expect((await run(7)).out).toMatch(/^PLACES: refreshed/);
    expect((await shown()).has(name), 'families would go to the old address').toBe(false); expect((await shown()).size).toBe(18);
    publishFiles(13); const back = await run(13);
    expect(back.out).toContain(`"backOnMap":["${name} (`);
    expect((await listDrafts('pending')).map((d) => [d.item.title.ca, d.item.lat])).toEqual([[name, lat]]);
    expect((await shown()).has(name), 'the editor decides').toBe(false);
  }, T);
  it.each([[2000, 0.018], [130, 0.0012]])('published with the form, then moved %i metres by a new copy: the editor sees both positions and has to choose (round 18 M1)', async (_, step) => {
    for (const d of await listDrafts('published')) expect(await press(d)).toEqual({ kind: 'published' });
    expect((await listDrafts('published')).every((d) => d.edited), 'as every place on the live site').toBe(true);
    const lib = map.elements.find((e) => e.tags?.amenity === 'library')!, name = lib.tags!.name, c = lib.center as { lat: number; lon: number }, lat = Number((c.lat - step).toFixed(6)), old = Math.round(c.lat * 1e6) / 1e6;
    const there = { ...lib, center: { lat, lon: c.lon }, bounds: { minlat: lat - 0.0001, maxlat: lat + 0.0001, minlon: c.lon - 0.0001, maxlon: c.lon + 0.0001 } };
    writeFileSync(path.join(live, 'data/osm-extract.json'), JSON.stringify({ ...map, date: '2026-12-20', elements: map.elements.map((e) => (e === lib ? there : e)) }));
    publishFiles(6); await run(6); expect((await shown()).has(name)).toBe(false);
    publishFiles(12); await run(12);
    const waiting = async () => (await listDrafts('pending')).find((d) => d.item.title.ca === name)!, at = async () => (await listItems()).find((i) => i.title.ca === name)?.lat;
    const d = await waiting(); expect(d.item.lat).toBe(old);
    expect(differences(d).map((x) => [x.key, x.theirs.map((t) => t.says.lat)])).toEqual([['where', [lat]]]);
    expect(differences(d)[0].theirs[0].label, 'the page says how far').toMatch(/km from the draft's point/);
    expect(await press(d), 'nothing chosen').toEqual({ kind: 'refused', why: 'choose' }); expect(await at()).toBeUndefined();
    expect(await press(await waiting(), { 'use-where': '0' })).toEqual({ kind: 'published' }); expect(await at()).toBe(lat);
    for (const x of await listDrafts('published')) expect(differences(x), 'the others: nothing to choose').toEqual([]);
  }, T);
  it('still begins a file after four minutes (round 18 m4)', async () => {
    publishFiles(6, { 6: gone('way', known(B).id) });
    const r = await run(6, 36_000); // the last one begins after 252 seconds, and all are read within 300
    expect(r.out).toMatch(/^PLACES: refreshed with the map of 2027-01-06/); expect((await shown()).has(B)).toBe(false);
  }, T);
});
/** What the browser sends when an editor opens the page of a place and presses Publish; `more`: what they changed. */
const press = (d: Awaited<ReturnType<typeof listDrafts>>[number], more: Record<string, string> = {}) => {
  const i = d.item, t = (v: unknown) => (v == null ? '' : String(v));
  const f: Record<string, string> = { action: 'publish', seen: seenOf(d), title: firstText(i.title), summary: firstText(i.description), ageMin: t(i.ageMin), ageMax: t(i.ageMax), price: t(i.price), indoor: i.indoor ? 'yes' : 'no',
    knownPlace: placeAt(loadPlaces(), i)?.id ?? '', placeName: t(i.placeName), address: t(i.address), town: t(i.town), lat: t(i.lat), lng: t(i.lng), bookingUrl: t(i.bookingUrl), ...more };
  return reviewDraft(d.id, { get: (k) => f[k] ?? '', all: (k) => (k === 'themes' ? i.themes : []) }, '2026-12-31T19:00');
};
const inPark = (e: Copy['elements'][0], park: string) => { const p = map.elements.find((x) => x.tags?.name === park)!.bounds as Record<string, number>, c = e.center as { lat: number; lon: number }; return c.lat >= p.minlat && c.lat <= p.maxlat && c.lon >= p.minlon && c.lon <= p.maxlon; };

describe('scripts/morning-read.sh', () => {
  const sh = (args: string[], env: Record<string, string | undefined>) => new Promise<{ out: string; code: number }>((done) => {
    const bin = path.join(dir, 'bin'); mkdirSync(bin, { recursive: true });
    // Stand-ins: nothing is installed, read or written; they only say what would have been started, and where.
    const fake = (name: string, body: string) => writeFileSync(path.join(bin, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
    fake('git', 'case "$*" in "worktree add"*) mkdir -p "$5/kiddu-santcugat";; esac; exit 0'); fake('npm', 'exit 0');
    fake('timeout', 'shift; exec "$@"'); fake('npx', 'echo "ran ${@: -1} live=${KIDDU_BLOBS_SITE_ID:+yes} local=${KIDDU_STORE_DIR:-no}"; case "$*" in *read-feed*) exit ${FEED:-0};; *) exit ${PLACES:-0};; esac');
    execFile('bash', [path.join(here, 'scripts/morning-read.sh'), ...args], { env: { ...process.env, KIDDU_STORE_DIR: undefined, ...env, PATH: `${bin}:${process.env.PATH}` } as unknown as NodeJS.ProcessEnv }, (e, out) => done({ out, code: e ? Number(e.code) : 0 }));
  });
  it('writes to the live store only when told to: families keep their data there (m5)', async () => {
    const no = await sh([], {});
    expect(no.code).toBe(2); expect(no.out).toMatch(/--live/); expect(no.out).not.toMatch(/ran /);
    const yes = await sh(['--live'], {});
    expect(yes.code).toBe(0); expect(yes.out.match(/live=yes local=no/g)).toHaveLength(2);
    const local = await sh([], { KIDDU_STORE_DIR: '/tmp/x' });
    expect(local.code).toBe(0); expect(local.out.match(/live= local=\/tmp\/x/g)).toHaveLength(2);
    expect((await sh(['--live'], { KIDDU_STORE_DIR: '/tmp/x' })).code, 'both: which one is meant?').toBe(2);
  });
  it('the feed decides the result, and the places are read either way', async () => {
    const bad = await sh(['--live'], { FEED: '1' });
    expect(bad.code).toBe(1); expect(bad.out).toMatch(/read-places/);
    expect((await sh(['--live'], { PLACES: '1' })).code).toBe(0);
  });
});
