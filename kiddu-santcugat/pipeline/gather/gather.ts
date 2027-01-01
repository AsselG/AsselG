import { createHash } from 'node:crypto';
import { newRun, spentInMonth, type RunReport, type SourceResult } from '../../lib/contexts/gathering/domain/run-report';
import { daysBetween } from '../../lib/time';
import { htmlToText } from '../html';
import { overpassQuery } from '../osm';
import { Desk } from './desk';
import type { GatherDeps } from './ports';
import { askAboutSecondEntries, readFeed } from './read-feed';
import { readMap, readWebPage } from './read-other';
import { reconcile } from './reconcile';
import { SourceBook, type SourceDef } from './source-book';
import { askAboutUnread, followMovedFeeds, forgetPast, hideUndecided, refreshFreshness, withdrawMissing } from './sweep';
import { Visit, type Run } from './visit';
import { Workspace } from './workspace';

export interface GatherCommand {
  area: string; only?: string;
  /** Read only sources of these types. */
  types?: string[];
  /** false: no AI (the hosted daily job). Web pages are then left for a run by hand. */
  ai?: boolean;
  now?: string;
  /** The daily job: events whose sources are all switched off go to the editor once, because nobody would notice a cancellation. */
  tidy?: boolean;
}

/**
 * Reads the sources and brings the store up to date. Per source, everything is worked out in memory and then written
 * once: the drafts, the public items, and last the page's fingerprint, so a run that stops half-way is simply done again.
 * An editor may press a button meanwhile: whatever changed since this run read it is left alone, and the next run continues from there.
 */
export async function gather(cmd: GatherCommand, deps: GatherDeps): Promise<RunReport> {
  const started = cmd.now ?? deps.clock();
  const report = newRun(cmd.area, started, deps.runSuffix());
  const book = new SourceBook(deps.sources, cmd.area);
  const sources = book.wanted(cmd.only, cmd.types);
  const daily = !!cmd.tidy && book.knowsArea(); // the hosted job, not a hand-picked source
  const spent = spentInMonth(await deps.store.runs.list(), started);
  const ws = await Workspace.open(deps.store);
  const run: Run = { deps, report, ws, book, desk: new Desk(ws, book, deps.rules, report), learned: new Map(), spent };

  hideUndecided(run);
  followMovedFeeds(run);
  for (const s of sources) {
    const result: SourceResult = { id: s.id, name: s.name ?? s.id, url: s.url ?? '', status: 'ok', extracted: 0, queued: 0, published: 0, rejected: 0 };
    report.sources.push(result);
    await visitSource(run, cmd, s, result);
  }
  const notRead = new Set(report.sources.filter((r) => r.status === 'error' || r.status === 'blocked-robots').map((r) => r.url));
  forgetPast(run, new Set(sources.map((s) => s.id)), notRead, daily);
  if (daily) askAboutUnread(run);
  await ws.save();

  report.costEur = Math.round(report.costEur * 10000) / 10000;
  report.finishedAt = cmd.now ?? deps.clock();
  await deps.store.runs.save(report);
  return report;
}

/** Why a source is not visited at all, or null. */
function notVisited(run: Run, cmd: GatherCommand, s: SourceDef): Pick<SourceResult, 'status' | 'error'> | null {
  if (!s.enabled || !['web', 'rss', 'overpass'].includes(s.type) || !s.url) return { status: 'disabled' };
  if (run.book.isExtraFeed(s)) return { status: 'error', error: 'not read: a town has one feed, because two can contradict each other. Switch one of them off in config/sources.yaml' };
  if (s.type === 'web' && cmd.ai === false) return { status: 'needs-ai' };
  if (run.book.isBlocked(new URL(s.url).hostname.toLowerCase())) return { status: 'blocklisted' };
  return null;
}

async function visitSource(run: Run, cmd: GatherCommand, s: SourceDef, result: SourceResult) {
  const { deps, report, ws } = run, { pages } = deps.store;
  const why = notVisited(run, cmd, s);
  if (why) { Object.assign(result, why); return; }
  const url = s.url!, structured = s.type !== 'web';
  const cache = await pages.get(url);
  if (s.type === 'overpass' && cache && daysBetween(cache.fetchedAt.slice(0, 10), report.startedAt.slice(0, 10)) < (s.refresh_days ?? 7)) { result.status = 'not-due'; return; }

  const page = await fetchPage(run, cmd, s, result, !cache);
  if (!page) return;
  report.totals.fetched += 1;
  const text = structured ? page.html : htmlToText(page.html, deps.rules.maxPageChars);
  const hash = createHash('sha1').update(text).digest('hex');
  if (cache?.hash === hash) {
    result.status = 'unchanged'; report.totals.unchanged += 1;
    // Structured sources cost nothing to read again, and the owner may have changed the publishing rule since.
    if (!structured) { await refreshFreshness(run, url); return; }
  } else report.totals.changed += 1;
  if (!structured && run.spent >= deps.rules.ai.budgetEur) { report.budgetReached = true; result.status = 'skipped-budget'; await refreshFreshness(run, url); return; }

  const visit = new Visit({ ...s, url }, new URL(url).hostname.toLowerCase(), result, ws.drafts.values());
  const reading = s.type === 'rss' ? readFeed(run, visit, text) : s.type === 'overpass' ? readMap(run, visit, text, page.copyOf) : await readWebPage(run, visit, text);
  if (!reading) return;
  for (const c of reading.candidates) reconcile(run, visit, c, reading.model);
  askAboutSecondEntries(run, visit);
  if (structured) withdrawMissing(run, visit);
  await ws.save();
  if (!page.copyOf) await pages.save({ url, hash, fetchedAt: report.startedAt });
}

/**
 * The page, or null with the reason in `result`. The public OpenStreetMap service refuses some servers:
 * until it has answered once (`neverRead`), the checked-in copy is used, with its own date (`copyOf`).
 */
async function fetchPage({ deps }: Run, cmd: GatherCommand, s: SourceDef, result: SourceResult, neverRead: boolean): Promise<{ html: string; copyOf: string | null } | null> {
  const url = s.url!, isMap = s.type === 'overpass';
  const allowed = await deps.reader.isAllowed(url);
  const page = allowed
    ? await deps.reader.page(isMap ? `${url}?data=${encodeURIComponent(overpassQuery(deps.areaName))}` : url)
    : { ok: false as const, error: 'refused by robots.txt' };
  if (page.ok) return { html: page.html, copyOf: null };
  if (isMap && neverRead && deps.mapCopy.area === cmd.area) {
    result.error = `using the copy of ${deps.mapCopy.date} (live service: ${page.error})`;
    return { html: JSON.stringify(deps.mapCopy), copyOf: deps.mapCopy.date };
  }
  result.status = allowed ? 'error' : 'blocked-robots';
  if (allowed) result.error = page.error;
  return null;
}
