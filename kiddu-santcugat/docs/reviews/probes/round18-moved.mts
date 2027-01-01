// Round 18, P1: a place moves 2 km in a new copy of the map (the fix for round 17 M2). Published in two ways: by the function alone, as in the
// builder's test, and by the editor's real form, with nothing changed in it. Local store, made-up change files, every other host refused.
// Run in kiddu-santcugat (npm ci, npm run config):  npx tsx --conditions=react-server docs/reviews/probes/round18-moved.mts
import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
const here = process.cwd(), dir = mkdtempSync(path.join(tmpdir(), 'round18-')), files = path.join(dir, 'files'), live = path.join(dir, 'live'), shim = path.join(dir, 'shim.mjs');
for (const k of ['KIDDU_BLOBS_SITE_ID', 'KIDDU_BLOBS_TOKEN']) delete process.env[k];
process.env.KIDDU_STORE_DIR = path.join(dir, 'store'); process.env.KIDDU_TEST_HOOKS = '1';
const G = await import(`${here}/lib/gathering.ts`), { store } = await import(`${here}/lib/store.ts`), { placeAt, loadPlaces } = await import(`${here}/lib/places.ts`);
writeFileSync(shim, `import fs from 'node:fs'; globalThis.fetch = async (i) => { const u = new URL(i instanceof Request ? i.url : String(i)); if (!u.hostname.startsWith('osm-planet')) throw new Error('refused ' + u.hostname);
const f = '${files}/' + (u.pathname.endsWith('state.txt') ? 'state.txt' : Number(u.pathname.split('/day/')[1].replace(/\\D/g, ''))); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };`);
mkdirSync(path.join(live, 'data'), { recursive: true }); mkdirSync(files);
for (const x of ['lib', 'pipeline', 'config', 'node_modules', 'package.json', 'tsconfig.json']) symlinkSync(path.join(here, x), path.join(live, x));
cpSync('data', path.join(live, 'data'), { recursive: true });
const map = JSON.parse(readFileSync('data/osm-extract.json', 'utf8')), lib = map.elements.find((e: any) => e.tags?.amenity === 'library'), name = lib.tags.name;
const lat = Number((lib.center.lat - 0.018).toFixed(6)), lon = lib.center.lon, there = { ...lib, center: { lat, lon }, bounds: { minlat: lat - 1e-4, maxlat: lat + 1e-4, minlon: lon - 1e-4, maxlon: lon + 1e-4 } };
const day = (n: number) => new Date(Date.parse('2026-12-31T00:00Z') + n * 864e5).toISOString().slice(0, 10);
const upTo = (last: number) => { for (let n = -40; n <= last; n++) writeFileSync(path.join(files, String(5223 + n)), gzipSync('<osmChange version="0.6"></osmChange>')); writeFileSync(path.join(files, 'state.txt'), `sequenceNumber=${5223 + last}\ntimestamp=${day(last)}T00\\:00\\:00Z\n`); };
const refresh = (n: number) => new Promise<string>((done) => { upTo(n); execFile(path.join(here, 'node_modules/.bin/tsx'), ['--conditions=react-server', path.join(here, 'scripts/read-places.mts')], { cwd: live, env: { ...process.env, NODE_NO_WARNINGS: '1', NODE_OPTIONS: `--import file://${shim}`, KIDDU_NOW: `${day(n)}T06:52` } as NodeJS.ProcessEnv }, (_e, o) => done(o.trim())); });
/** What the browser sends when an editor opens the page and presses Publish without touching a field (app/[lang]/admin/queue/[id]/page.tsx). */
const untouched = (d: any, more: Record<string, string> = {}) => { const i = d.item, f: Record<string, string> = { action: 'publish', seen: G.seenOf(d), title: G.firstText(i.title), summary: G.firstText(i.description), start: i.start ?? '', end: i.end ?? '', ageMin: `${i.ageMin ?? ''}`, ageMax: `${i.ageMax ?? ''}`, price: `${i.price ?? ''}`, indoor: i.indoor ? 'yes' : 'no', knownPlace: placeAt(loadPlaces(), i)?.id ?? '', placeName: i.placeName ?? '', address: i.address ?? '', town: i.town ?? '', lat: `${i.lat ?? ''}`, lng: `${i.lng ?? ''}`, bookingUrl: i.bookingUrl ?? '', ...more }; return { get: (k: string) => f[k] ?? '', all: (k: string) => (k === 'themes' ? i.themes : []) }; };
const shown = async () => { const i = (await G.listItems()).find((x: any) => x.title.ca === name); return i ? `PUBLIC at ${i.lat}, checked ${i.lastChecked}` : 'off'; };
for (const how of ['the function alone (builder\'s test)', 'the editor\'s form, nothing changed']) {
  for (const k of await store().list('')) await store().del(k); writeFileSync(path.join(live, 'data/osm-extract.json'), JSON.stringify(map));
  await refresh(0);
  const press = async (when: string) => { const out: string[] = []; for (const d of await G.listDrafts('pending')) { if (how.startsWith('the function')) await G.publishDraft(d, 'editor', when); else out.push((await G.reviewDraft(d.id, untouched(d), when)).kind); } return [...new Set(out)].join(); };
  const r = await press(`${day(0)}T18:00`); console.log(`\n== published by ${how} ${r}\n31 Dec: ${await shown()} (the map: ${lib.center.lat})`);
  writeFileSync(path.join(live, 'data/osm-extract.json'), JSON.stringify({ ...map, date: '2026-12-20', elements: map.elements.map((e: any) => (e === lib ? there : e)) }));
  console.log(`6 Jan, the map has it at ${lat}: ${(await refresh(6)).slice(0, 200)}\n   families: ${await shown()}`);
  console.log(`12 Jan: ${(await refresh(12)).slice(0, 260)}\n   families: ${await shown()}`);
  for (const d of await G.listDrafts('pending')) console.log(`   waiting: ${G.firstText(d.item.title)} at ${d.item.lat}; questions ${JSON.stringify(d.issues)}; differences shown: ${JSON.stringify(G.differences(d))}; link ${d.sources.map((s: any) => s.url)}; source text: ${JSON.stringify(d.sources.map((s: any) => s.excerpt))}`);
  await press(`${day(12)}T18:00`); console.log(`   the editor presses Publish again: families: ${await shown()}`);
  await refresh(18); console.log(`18 Jan: families: ${await shown()}`);
}
rmSync(dir, { recursive: true, force: true }); process.exit(0);
