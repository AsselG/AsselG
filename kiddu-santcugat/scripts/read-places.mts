// Keeps the public places fresh. OpenStreetMap's live service refuses the site's servers, so about once a week the copy of the map is brought
// up to date with OpenStreetMap's own daily change files (its open data on Amazon) and read into the store, as the site would do it.
// Started by scripts/morning-read.sh, in the folder of the version that is live. No AI. Prints counts only.
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { answerWith, applyDays, called, ChangeReader, daysBetween, daysToRead, isOff, onMap, startFrom, type Copy, type Day } from './osm-changes';

const at = (p: string) => `${process.cwd()}/${p}`;
const { loadSources, now, runPipeline } = await import(at('pipeline/run.ts'));
const { getPageCache, listItems, savePageCache } = await import(at('lib/gathering.ts'));
const { store } = await import(at('lib/store.ts'));
const { siteConfig } = await import(at('lib/config.ts'));
const AREA = 'sant-cugat', KEY = `osmcopy:${AREA}`, FILES = 'https://osm-planet-eu-central-1.s3.eu-central-1.amazonaws.com/planet/replication/day';
const BUDGET = 300_000, LAST = 360_000, began = performance.now(), used = () => performance.now() - began; // morning-read.sh stops this script after 420 seconds
const bye = (line: string, code: number): never => { console.log(line); process.exit(code); };

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(Math.max(1, Math.round(Math.min(120_000, LAST - used())))) });
  if (!res.ok) throw new Error(`change files: HTTP ${res.status}`);
  return res;
}
/** A connection that breaks in the middle of 100 MB is nothing special: the file is read again from the start. */
const readDay = (n: number, copy: Copy, tries = 3): Promise<Day> => readOnce(n, copy).catch((e) => { if (tries > 1 && used() < LAST) return readDay(n, copy, tries - 1); throw e; });
async function readOnce(n: number, copy: Copy): Promise<Day> {
  const name = String(n).padStart(9, '0').replace(/(\d{3})(?=\d)/g, '$1/');
  const reader = new ChangeReader(copy), text = Readable.fromWeb((await get(`${FILES}/${name}.osc.gz`)).body as never).on('error', (e) => text.destroy(e)).pipe(createGunzip({ chunkSize: 1 << 20 }));
  for await (const piece of text) reader.push((piece as Buffer).toString('latin1'));
  reader.end();
  return reader;
}

try {
  const file = loadSources(), source = file.areas[AREA].find((s: { type: string; enabled: boolean; url?: string }) => s.type === 'overpass' && s.enabled && s.url);
  if (!source) bye('PLACES: switched off in config/sources.yaml', 0);
  const today: string = now().slice(0, 10), cache = await getPageCache(source.url), read = cache?.fetchedAt.slice(0, 10), every = Math.max(1, (source.refresh_days ?? 7) - 1); // a day before the site would ask
  if (read && daysBetween(read, today) < every) bye(`PLACES: fresh, read on ${read}`, 0);

  const kept = await store().get(KEY) as Copy | null, built = (await import(at('data/osm-extract.json'), { with: { type: 'json' } })).default as Copy;
  const copy = startFrom(built, kept);
  const todo = daysToRead(await (await get(`${FILES}/state.txt`)).text(), copy.date, today);
  const { next, changed, left, error } = await applyDays(copy, todo.files, todo.date, siteConfig().pipeline?.keep_decisions_days ?? 180, readDay, () => used() > BUDGET);

  // What the site showed until now, against what it may show: every place that goes off is named, whatever the reason.
  const names = (c: Copy) => new Map(onMap(c).map((e) => [`${e.type}/${e.id}`, called(e, c)])), was = names(kept ?? built), is = names(next);
  const far = (c: Copy, id: string) => (c.elements.some((e) => e.moved && `${e.type}/${e.id}` === id) ? ' (moved on the map: check its position)' : '');
  const watched = new Set((kept ?? built).elements.filter(isOff).map((e) => `${e.type}/${e.id}`));
  const gone = [...was].filter(([id]) => !is.has(id)).map(([id, name]) => name + far(next, id)), back = [...is].filter(([id]) => watched.has(id)).map(([id, name]) => name + far(kept ?? built, id));
  if (error && left === todo.files.length) throw error;
  if (left) {
    await store().set(KEY, { ...next, partial: true }); // only our copy of the map: the site gets the places when all days are read
    bye(`PLACES: NOT refreshed (${left} of ${todo.files.length} days of changes are still to be read${error ? `: ${error.message}` : ''}; the copy is now of ${next.date} ${JSON.stringify({ removedFromMap: gone, backOnMap: back })}); the site keeps what it has and it is tried again tomorrow`, 1);
  }
  source.refresh_days = 0; // this script decides when
  process.env.KIDDU_SOURCES_PATH = path.join(tmpdir(), `kiddu-sources-${process.pid}.json`);
  writeFileSync(process.env.KIDDU_SOURCES_PATH, JSON.stringify(file));
  globalThis.fetch = answerWith(globalThis.fetch, source.url, next);
  const run = await runPipeline({ area: AREA, ai: false, tidy: true, types: ['overpass'] }), r = run.sources.find((x: { id: string }) => x.id === source.id);
  if (r?.error || (r?.status !== 'ok' && r?.status !== 'unchanged')) {
    if (cache) await savePageCache(cache); // the pipeline noted this reading as done: take that back, or nobody tries again for a week
    throw new Error(r?.error ?? r?.status ?? 'not read');
  }
  await store().set(KEY, next);
  const places = (await listItems()).filter((i: { type: string }) => i.type === 'place');
  bye(`PLACES: refreshed with the map of ${todo.date} ${JSON.stringify({ days: todo.files.length, changed, drawnAgain: onMap(next).filter((e) => e.now).length, removedFromMap: gone, backOnMap: back, listed: r.extracted, new: run.totals.queued, takenOff: run.totals.withdrawn ?? 0, public: places.length, checkedToday: places.filter((i: { lastChecked: string }) => i.lastChecked === today).length })}`, 0);
} catch (e) {
  const err = e as Error & { cause?: { code?: string } };
  bye(`PLACES: NOT refreshed (${err.message}${err.cause?.code ? `, ${err.cause.code}` : ''}); the site keeps what it has and it is tried again tomorrow`, 1);
}
