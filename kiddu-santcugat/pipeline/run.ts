import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import YAML from 'yaml';
import { areaConfig, siteConfig } from '../lib/config';
import extract from '../data/osm-extract.json';
import generated from '../lib/generated/config.json';
import {
  changeItems, dedupeKey, deleteDraft, draftIdOf, firstText, getPageCache, itemIdOf, itemOf, listDrafts, listItems, monthSpend,
  saveDraft, savePageCache, saveRun, type Draft, type RunReport, type SourceResult,
} from '../lib/gathering';
import { loadPlaces, norm, type Place } from '../lib/places';
import { daysBetween, toNaive } from '../lib/time';
import type { Item } from '../lib/types';
import { htmlToText } from './html';
import { PoliteFetcher } from './fetch';
import { makeExtractor, type Extractor, type ExtractResult } from './extract';
import { verify, type Verified } from './verify';
import { feedToDraft, parseRss, type FeedItem } from './feeds';
import { osmPlaces, overpassQuery } from './osm';
import { testHooksOn } from '../lib/test-hooks';

export interface SourceDef {
  id: string; name?: string; type: string; url?: string; enabled: boolean; note?: string;
  /** rss: only events whose title has a word starting with one of these / none of these. */
  titles_with?: string[]; titles_without?: string[];
  /** overpass: days between two reads (places change slowly). */
  refresh_days?: number;
}
interface SourcesFile { blocklist?: string[]; areas: Record<string, SourceDef[]> }

/** config/sources.yaml, as built into the site (the hosted job cannot read files). Tests bring their own. */
export function loadSources(): SourcesFile {
  const p = process.env.KIDDU_SOURCES_PATH;
  return p ? YAML.parse(fs.readFileSync(p, 'utf8')) : (generated.sources as unknown as SourcesFile);
}

export const now = () => (testHooksOn() && process.env.KIDDU_NOW) || toNaive(new Date());
const hash = (s: string) => createHash('sha1').update(s).digest('hex');
const log = (...a: unknown[]) => console.error('[pipeline]', ...a);

/** Events of a feed that count for families, by the words in their titles (config: titles_with, titles_without). */
function forFamilies(list: FeedItem[], s: SourceDef): FeedItem[] {
  const has = (title: string, words: string[]) => words.some((w) => ` ${norm(title)} `.includes(` ${norm(w)}`));
  return list.filter((f) => (!s.titles_with || has(f.title, s.titles_with)) && !has(f.title, s.titles_without ?? []));
}

export interface RunOptions {
  area: string; only?: string; extractor?: Extractor;
  /** Read only sources of these types. */
  types?: string[];
  /** false: no AI (the hosted daily job). Web pages are then left for a run by hand. */
  ai?: boolean;
  now?: string;
}

/**
 * Reads the sources and brings the store up to date. Per source, everything is worked out in memory and then written
 * once: the public items, the drafts, and last the page's fingerprint, so a run that stops half-way is simply done again.
 */
export async function runPipeline(opts: RunOptions): Promise<RunReport> {
  const site = siteConfig();
  const pc = site.pipeline;
  const area = areaConfig(opts.area);
  const started = opts.now ?? now();
  const run: RunReport = {
    runId: `${started.replace(/[-:T]/g, '').slice(0, 12)}-${randomBytes(3).toString('hex')}`, area: opts.area,
    startedAt: started, finishedAt: started, budgetReached: false,
    aiCalls: { total: 0 }, tokens: { input: 0, output: 0 }, costEur: 0,
    totals: { fetched: 0, changed: 0, extracted: 0, published: 0, queued: 0, rejected: 0, unchanged: 0, skipped: 0, escalated: 0, invalid: 0, freshnessChecked: 0, withdrawn: 0 },
    sources: [],
  };
  const file = loadSources();
  const blocklist = (file.blocklist ?? []).map((d) => d.toLowerCase());
  const sources = (file.areas[opts.area] ?? []).filter((s) => (!opts.only || s.id === opts.only) && (!opts.types || opts.types.includes(s.type)));
  const fetcher = new PoliteFetcher({ userAgent: pc.user_agent, delayMs: pc.request_delay_ms, timeoutMs: pc.timeout_ms });
  const extractor = opts.extractor ?? makeExtractor();
  const places = loadPlaces();
  const venues = new Map<string, Place>(); // places learned from other events in the feeds
  const budget = Number(site.ai.monthly_budget_eur);
  let spent = await monthSpend(started);
  const primary = String(site.ai.extraction_model), fallback = String(site.ai.escalation_model);
  const effort = pc.extraction_effort;

  const charge = (model: string, r: ExtractResult) => {
    run.aiCalls[model] = (run.aiCalls[model] ?? 0) + 1;
    run.aiCalls.total += 1;
    run.tokens.input += r.usage.input; run.tokens.output += r.usage.output;
    const price = pc.prices_usd_per_million_tokens[model] ?? { input: 0, output: 0 };
    const eur = ((r.usage.input * price.input + r.usage.output * price.output) / 1_000_000) * pc.eur_per_usd;
    run.costEur += eur; spent += eur;
  };

  // What the store holds, read once. Changes are kept here and written by save().
  const today = started.slice(0, 10);
  const drafts = new Map((await listDrafts()).map((d) => [d.id, d]));
  const items = new Map((await listItems()).map((i) => [i.id, i]));
  const changedDrafts = new Set<string>(), put = new Map<string, Item>(), remove = new Set<string>();
  const keepDraft = (d: Draft) => { drafts.set(d.id, d); changedDrafts.add(d.id); };
  const keepItem = (i: Item) => { items.set(i.id, i); put.set(i.id, i); remove.delete(i.id); };
  const dropItem = (id: string) => { items.delete(id); put.delete(id); remove.add(id); };
  const save = async () => {
    await changeItems([...put.values()], [...remove]);
    const ids = [...changedDrafts];
    for (let n = 0; n < ids.length; n += 20) await Promise.all(ids.slice(n, n + 20).map((id) => (drafts.has(id) ? saveDraft(drafts.get(id)!) : deleteDraft(id))));
    put.clear(); remove.clear(); changedDrafts.clear();
  };

  /** The owner's rule (config: publishing): only without open questions, and never what an editor changed or took off. */
  const publishesItself = (d: Draft) => site.publishing.auto_publish && !d.held && !d.edited && d.issues.length === 0
    && d.confidence >= site.publishing.auto_publish_min_confidence && d.item.lat != null;
  const publish = (d: Draft, r: SourceResult) => {
    d.status = 'published'; d.origin = 'auto'; d.updatedAt = started;
    keepItem(itemOf(d, 'auto', started)); keepDraft(d);
    run.totals.published += 1; r.published += 1;
  };

  /** Keeps published items from this page marked as checked today: the page is still there. */
  const refreshFreshness = async (url: string) => {
    for (const it of items.values()) if ((it.sources ?? [it.sourceUrl]).includes(url) && it.lastChecked !== today) { keepItem({ ...it, lastChecked: today }); run.totals.freshnessChecked += 1; }
    await save();
  };

  /**
   * A feed lists everything that is coming, so what is no longer in it was cancelled or moved: families must not go.
   * When most of it is gone at once something is wrong with the feed: nothing is taken off, and the dashboard says so.
   */
  const withdrawMissing = (url: string, seen: Set<string>, r: SourceResult) => {
    const known = [...drafts.values()].filter((d) => (d.status === 'published' || d.status === 'pending')
      && d.sources.some((x) => x.url === url) && (d.item.type === 'place' || (d.item.start ?? '') > started));
    const gone = known.filter((d) => !seen.has(d.id));
    if (gone.length >= 5 && gone.length > known.length / 2) { r.status = 'error'; r.error = `${gone.length} of ${known.length} are suddenly missing; nothing was taken off`; return; }
    for (const d of gone) {
      const left = d.sources.filter((x) => x.url !== url), it = items.get(itemIdOf(d.id));
      if (left.length) { d.sources = left; if (it) keepItem({ ...it, sources: left.map((x) => x.url) }); keepDraft(d); continue; }
      d.status = 'withdrawn'; d.updatedAt = started; keepDraft(d);
      if (it) dropItem(it.id);
      run.totals.withdrawn = (run.totals.withdrawn ?? 0) + 1;
    }
  };

  /** Past events leave the queue the next day, and the site's archive after config freshness.hide_after_days. */
  const forgetPast = (sourceIds: Set<string>) => {
    for (const d of [...drafts.values()]) {
      const day = (d.item.end ?? d.item.start)?.slice(0, 10);
      if (d.item.type !== 'event' || !day || day >= today || !d.sources.some((x) => sourceIds.has(x.sourceId))) continue;
      if (d.status === 'published' && daysBetween(day, today) <= site.freshness.hide_after_days) continue;
      drafts.delete(d.id); changedDrafts.add(d.id);
      if (items.has(itemIdOf(d.id))) dropItem(itemIdOf(d.id));
    }
  };

  for (const s of sources) {
    const r: SourceResult = { id: s.id, name: s.name ?? s.id, url: s.url ?? '', status: 'ok', extracted: 0, queued: 0, published: 0, rejected: 0 };
    run.sources.push(r);
    if (!s.enabled || !['web', 'rss', 'overpass'].includes(s.type) || !s.url) { r.status = 'disabled'; continue; }
    if (s.type === 'web' && opts.ai === false) { r.status = 'needs-ai'; continue; }
    const host = new URL(s.url).hostname.toLowerCase();
    if (blocklist.some((d) => host === d || host.endsWith(`.${d}`))) { r.status = 'blocklisted'; continue; }
    if (!(await fetcher.isAllowed(s.url))) { r.status = 'blocked-robots'; continue; }
    const structured = s.type !== 'web';
    const cache = await getPageCache(s.url);
    if (s.type === 'overpass' && cache && daysBetween(cache.fetchedAt.slice(0, 10), today) < (s.refresh_days ?? 7)) { r.status = 'not-due'; continue; }
    let page = await fetcher.page(s.type === 'overpass' ? `${s.url}?data=${encodeURIComponent(overpassQuery(area.name))}` : s.url);
    // The public OpenStreetMap service refuses some servers. Until it has answered once, the checked-in copy is used, with its own date.
    const copyOf = !page.ok && s.type === 'overpass' && !cache && extract.area === opts.area ? extract.date : null;
    if (copyOf && !page.ok) { r.error = `using the copy of ${copyOf} (live service: ${page.error})`; page = { ok: true, html: JSON.stringify(extract) }; }
    if (!page.ok) { r.status = 'error'; r.error = page.error; continue; }
    run.totals.fetched += 1;
    const text = structured ? page.html : htmlToText(page.html, pc.max_page_chars);
    const h = hash(text);
    if (cache?.hash === h) {
      r.status = 'unchanged'; run.totals.unchanged += 1;
      // Structured sources cost nothing to read again, and the owner may have changed the publishing rule since.
      if (!structured) { await refreshFreshness(s.url); continue; }
    } else run.totals.changed += 1;

    // Structured official feeds: facts come straight from the feed, no AI involved.
    let candidates: { v: Verified; excerpt: string; key?: string }[];
    let model = 'feed';
    if (s.type === 'rss') {
      const all = parseRss(text);
      if (!all.length) { r.status = 'error'; r.error = 'the feed is empty'; continue; }
      for (const f of all) {
        const { item } = feedToDraft(f, { now: '', places: [], defaultTown: area.name });
        const n = norm(f.lloc);
        if (n && item?.lat != null && item.lng != null && !venues.has(n)) venues.set(n, { id: n, name: f.lloc, aliases: [], address: '', lat: item.lat, lng: item.lng });
      }
      candidates = forFamilies(all, s).map((f) => {
        const known = venues.get(norm(f.lloc));
        return { v: feedToDraft(f, { now: started, places: known ? [known, ...places] : places, defaultTown: area.name }), excerpt: `${f.title}\n${f.datainici} ${f.hora}\n${f.lloc}\n\n${f.description}`.slice(0, 6000) };
      });
    } else if (s.type === 'overpass') {
      model = 'openstreetmap';
      let found;
      try { found = osmPlaces(JSON.parse(text).elements, { now: copyOf ?? started, town: area.name }); } catch { found = null; }
      if (!found?.length) { r.status = 'error'; r.error = 'no places in the answer'; continue; }
      candidates = found.map((x) => ({ ...x, excerpt: `${x.v.item.title.ca}\n${x.v.item.sourceUrl}` }));
    } else {
      if (spent >= budget) { run.budgetReached = true; r.status = 'skipped-budget'; await refreshFreshness(s.url); continue; }
      const input = { url: s.url, text, today: started.slice(0, 10), areaName: area.name, effort };
      let res = await extractor.extract({ ...input, model: primary });
      charge(primary, res);
      model = primary;
      if (!res.ok) {
        log(`${s.id}: ${res.error} with ${primary}; retrying once with ${fallback}`);
        run.totals.escalated += 1;
        if (spent >= budget) { run.budgetReached = true; r.status = 'skipped-budget'; continue; }
        res = await extractor.extract({ ...input, model: fallback });
        charge(fallback, res);
        model = fallback;
      }
      if (!res.ok) { r.status = 'invalid-output'; r.error = res.error; run.totals.invalid += 1; continue; }
      const excerpt = text.slice(0, 6000);
      candidates = res.data.items.map((x) => ({ v: verify(x, text, { now: started, url: s.url!, places, defaultTown: area.name, sourceUrl: s.url! }), excerpt }));
    }

    const seen = new Set<string>();
    for (const { v, excerpt, key: own } of candidates) {
      run.totals.extracted += 1; r.extracted += 1;
      if (v.rejectReason) { run.totals.rejected += 1; r.rejected += 1; continue; }
      const key = own ?? dedupeKey({ title: firstText(v.item.title), start: v.item.start ?? null, placeName: v.item.placeName ?? null, town: v.item.town });
      const id = draftIdOf(key);
      seen.add(id);
      const src = { sourceId: s.id, url: s.url, excerpt, fetchedAt: started };
      const d = drafts.get(id);
      if (!d) {
        const fresh: Draft = { id, key, status: 'pending', item: { ...v.item, id }, evidence: v.evidence, issues: v.issues, confidence: v.confidence, model, sources: [src], runId: run.runId, createdAt: started, updatedAt: started };
        if (publishesItself(fresh)) publish(fresh, r);
        else { keepDraft(fresh); run.totals.queued += 1; r.queued += 1; }
        continue;
      }
      d.sources = d.sources.some((x) => x.url === s.url) ? d.sources.map((x) => (x.url === s.url ? src : x)) : [...d.sources, src];
      keepDraft(d);
      if (d.status === 'rejected') { run.totals.skipped += 1; continue; } // rejected before: never re-queued
      if (!d.edited) { d.item = { ...v.item, id }; d.evidence = v.evidence; d.issues = v.issues; d.confidence = d.status === 'pending' ? Math.max(d.confidence, v.confidence) : v.confidence; d.model = model; }
      if (d.status === 'published') {
        const it = items.get(itemIdOf(id));
        // Untouched by an editor: age, price or link follow the source. Otherwise only "checked today".
        if (d.origin === 'auto' && publishesItself(d)) keepItem(itemOf(d, 'auto', started));
        else if (it) keepItem({ ...it, lastChecked: v.item.lastChecked, sources: d.sources.map((x) => x.url) });
        run.totals.skipped += 1; continue;
      }
      d.updatedAt = started; d.runId = run.runId;
      if (publishesItself(d)) { publish(d, r); continue; }
      d.status = 'pending'; run.totals.skipped += 1;
    }
    if (structured) withdrawMissing(s.url, seen, r);
    await save();
    if (!copyOf) await savePageCache({ url: s.url, hash: h, fetchedAt: started });
  }
  forgetPast(new Set(sources.map((s) => s.id)));
  await save();
  run.costEur = Math.round(run.costEur * 10000) / 10000;
  run.finishedAt = opts.now ?? now();
  await saveRun(run);
  return run;
}
