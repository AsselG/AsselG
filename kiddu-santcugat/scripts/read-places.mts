// Keeps the public places fresh. OpenStreetMap's live service refuses the site's servers, so about once a week the copy of the map is brought
// up to date with OpenStreetMap's own daily change files (its open data on Amazon) and read into the store, as the site would do it.
// Started by scripts/morning-read.sh, in the folder of the version that is live. No AI. Prints counts only.
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { adoptIds, answerWith, applyChanges, ChangeReader, daysToRead, followed, type Copy, type Day } from './osm-changes';

const at = (p: string) => `${process.cwd()}/${p}`;
const { loadSources, now, runPipeline } = await import(at('pipeline/run.ts'));
const { getPageCache, listItems } = await import(at('lib/gathering.ts'));
const { store } = await import(at('lib/store.ts'));
const AREA = 'sant-cugat', KEY = `osmcopy:${AREA}`, FILES = 'https://osm-planet-eu-central-1.s3.eu-central-1.amazonaws.com/planet/replication/day';
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / 86_400_000);
const bye = (line: string, code: number): never => { console.log(line); process.exit(code); };

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`change files: HTTP ${res.status}`);
  return res;
}
async function readDay(n: number, ids: string[]): Promise<Day> {
  const name = String(n).padStart(9, '0').replace(/(\d{3})(?=\d)/g, '$1/');
  const reader = new ChangeReader(ids), text = Readable.fromWeb((await get(`${FILES}/${name}.osc.gz`)).body as never).on('error', (e) => text.destroy(e)).pipe(createGunzip({ chunkSize: 1 << 20 }));
  for await (const piece of text) reader.push((piece as Buffer).toString('latin1'));
  reader.end();
  return reader;
}

try {
  const file = loadSources(), source = file.areas[AREA].find((s: { type: string; enabled: boolean; url?: string }) => s.type === 'overpass' && s.enabled && s.url);
  if (!source) bye('PLACES: switched off in config/sources.yaml', 0);
  const today: string = now().slice(0, 10), read = (await getPageCache(source.url))?.fetchedAt.slice(0, 10), every = Math.max(1, (source.refresh_days ?? 7) - 1); // a day before the site would ask
  if (read && days(read, today) < every) bye(`PLACES: fresh, read on ${read}`, 0);

  const kept = await store().get(KEY) as Copy | null, built = (await import(at('data/osm-extract.json'), { with: { type: 'json' } })).default as Copy;
  const copy = kept && kept.date >= built.date ? kept : adoptIds(built, kept);
  const todo = daysToRead(await (await get(`${FILES}/state.txt`)).text(), copy.date, today);
  const ids = followed(copy), queue = [...todo.files], all: Day[] = [];
  await Promise.all([1, 2, 3, 4].map(async () => { for (let n = queue.shift(); n; n = queue.shift()) all.push(await readDay(n, ids)); }));
  const next = applyChanges(copy, all, todo.date);

  source.refresh_days = every;
  process.env.KIDDU_SOURCES_PATH = path.join(tmpdir(), `kiddu-sources-${process.pid}.json`);
  writeFileSync(process.env.KIDDU_SOURCES_PATH, JSON.stringify(file));
  globalThis.fetch = answerWith(globalThis.fetch, source.url, next);
  const run = await runPipeline({ area: AREA, ai: false, tidy: true, types: ['overpass'] }), r = run.sources.find((x: { id: string }) => x.id === source.id);
  if (r?.status !== 'ok' && r?.status !== 'unchanged') throw new Error(r?.error ?? r?.status ?? 'not read');
  if (r.error) throw new Error(r.error);
  await store().set(KEY, next);
  const still = new Set(next.elements.map((e) => `${e.type}/${e.id}`)), gone = copy.elements.filter((e) => !still.has(`${e.type}/${e.id}`)).map((e) => e.tags?.name ?? 'a playground without a name');
  const places = (await listItems()).filter((i: { type: string }) => i.type === 'place');
  bye(`PLACES: refreshed with the map of ${todo.date} ${JSON.stringify({ days: todo.files.length, changed: new Set(all.flatMap((d) => [...d.found.keys()])).size, drawnAgain: next.elements.filter((e) => e.now).length, removedFromMap: gone, listed: r.extracted, new: run.totals.queued, takenOff: run.totals.withdrawn ?? 0, public: places.length, checkedToday: places.filter((i: { lastChecked: string }) => i.lastChecked === today).length })}`, 0);
} catch (e) {
  const err = e as Error & { cause?: { code?: string } };
  bye(`PLACES: NOT refreshed (${err.message}${err.cause?.code ? `, ${err.cause.code}` : ''}); the site keeps what it has and it is tried again tomorrow`, 1);
}
