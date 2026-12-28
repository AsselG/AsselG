import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import YAML from 'yaml';
import { areaConfig, siteConfig } from '../lib/config';
import extract from '../data/osm-extract.json';
import generated from '../lib/generated/config.json';
import {
  agree, ASK, CHANGED, changeItems, dedupeKey, deleteItem, differences, draftIdOf, firstText, getDraft, getPageCache, itemIdOf, itemOf, lastDay, listDrafts, listItems, monthSpend,
  replaceDraft, savePageCache, saveRun, SECOND, type Draft, type DraftItem, type RunReport, type Says, type SourceRef, type SourceResult,
} from '../lib/gathering';
import { loadPlaces, norm, type Place } from '../lib/places';
import { daysBetween, toNaive } from '../lib/time';
import type { Item } from '../lib/types';
import { htmlToText } from './html';
import { PoliteFetcher } from './fetch';
import { makeExtractor, type Extractor, type ExtractResult } from './extract';
import { verify, type Verified } from './verify';
import { MENTIONED, WORDS, cancelledFacts, eventNumber, factsOf, GONE, feedToDraft, isCancelled, parseRss, untilOf, whenText, withoutCancelled, type FeedItem } from './feeds';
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
  /** The daily job: events whose sources are all switched off go to the editor once, because nobody would notice a cancellation. */
  tidy?: boolean;
}

/**
 * Reads the sources and brings the store up to date. Per source, everything is worked out in memory and then written
 * once: the drafts, the public items, and last the page's fingerprint, so a run that stops half-way is simply done again.
 * An editor may press a button meanwhile: whatever changed since this run read it is left alone, and the next run continues from there.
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
  const daily = !!opts.tidy && opts.area in file.areas; // the hosted job, not a hand-picked source
  const active = new Set(Object.values(file.areas).flat().filter((x) => x?.enabled && x.url).map((x) => x.url!)); // pages still being read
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
  // Items first: publishing writes the draft before the item, so an item seen here has its decision in the drafts read after it.
  const items = new Map((await listItems()).map((i) => [i.id, i]));
  const drafts = new Map((await listDrafts()).map((d) => [d.id, d]));
  const draftWas = new Map([...drafts].map(([id, d]) => [id, JSON.stringify(d)])), itemWas = new Map([...items].map(([id, i]) => [id, JSON.stringify(i)]));
  const changedDrafts = new Set<string>(), put = new Map<string, Item>(), remove = new Set<string>();
  const keepDraft = (d: Draft) => { drafts.set(d.id, d); changedDrafts.add(d.id); };
  const keepItem = (i: Item) => { items.set(i.id, i); put.set(i.id, i); remove.delete(i.id); };
  const dropItem = (id: string) => { if (items.delete(id)) remove.add(id); put.delete(id); };
  const reload = async () => {
    items.clear(); itemWas.clear();
    for (const i of await listItems()) { items.set(i.id, i); itemWas.set(i.id, JSON.stringify(i)); }
  };
  const save = async () => {
    const ids = [...changedDrafts], lost = new Set<string>();
    for (let n = 0; n < ids.length; n += 20) await Promise.all(ids.slice(n, n + 20).map(async (id) => {
      const next = drafts.get(id) ?? null;
      if (await replaceDraft(id, next, draftWas.get(id))) { if (next) draftWas.set(id, JSON.stringify(next)); else draftWas.delete(id); return; }
      lost.add(itemIdOf(id)); // an editor was faster: take over what they decided
      const theirs = await getDraft(id);
      if (theirs) { drafts.set(id, theirs); draftWas.set(id, JSON.stringify(theirs)); } else { drafts.delete(id); draftWas.delete(id); }
    }));
    const mine = [...put.values()].filter((i) => !lost.has(i.id)), gone = [...remove].filter((id) => !lost.has(id));
    const fresh = mine.filter((i) => !itemWas.has(i.id));
    if (mine.length || gone.length || lost.size) { await changeItems(mine, gone, itemWas); await reload(); }
    // Rejected in the moment between the two writes above.
    await Promise.all(fresh.map(async (i) => { const d = await getDraft(i.id.replace(/^s-/, '')); if (d && d.status !== 'published') { await deleteItem(i.id); items.delete(i.id); itemWas.delete(i.id); } }));
    put.clear(); remove.clear(); changedDrafts.clear();
  };

  /** The owner's rule (config: publishing): only without open questions, and never what an editor changed or took off. */
  const fine = (d: Draft) => !d.held && !d.edited && d.issues.length === 0 && d.confidence >= site.publishing.auto_publish_min_confidence && d.item.lat != null;
  const publishesItself = (d: Draft) => site.publishing.auto_publish && fine(d);
  const publish = (d: Draft, r: SourceResult) => {
    d.status = 'published'; d.origin = 'auto'; d.updatedAt = started;
    keepItem(itemOf(d, 'auto', started)); keepDraft(d);
    run.totals.published += 1; r.published += 1;
  };
  /** Questions to the editor. Each kind replaces only itself: a new question never hides an older one that is still open. */
  const ASKS = {
    changed: CHANGED, second: SECOND, disagree: 'the pages say another day, time or place',
    split: 'one page said cancelled and no longer lists it, or is no longer read; another page still lists it', back: 'the source had taken it off and lists it again',
    unread: 'its source is no longer read, so nobody would notice a change or a cancellation',
  };
  type Kind = keyof typeof ASKS;
  const asked = (d: Draft, kind: Kind) => d.issues.some((x) => x.startsWith(ASK + ASKS[kind]));
  const answer = (d: Draft, kind: Kind) => { d.issues = d.issues.filter((x) => !x.startsWith(ASK + ASKS[kind])); };
  const ask = (d: Draft, kind: Kind, more = '') => { answer(d, kind); d.issues.push(ASK + ASKS[kind] + more); };
  /** What the texts of all its pages raise together. */
  const askWhatTextsSay = (d: Draft) => {
    d.issues = [...new Set([...d.issues.filter((x) => x !== MENTIONED && x !== WORDS), ...d.sources.filter((x) => active.has(x.url)).flatMap((x) => x.asks ?? [])])];
  };
  /** Off the site until an editor has looked. Every open warning is listed, not only the new one. */
  const askEditor = (d: Draft, kind?: Kind, more = '') => {
    if (kind) { ask(d, kind, more); askWhatTextsSay(d); }
    if (d.status === 'published') run.totals.queued += 1;
    d.status = 'pending'; d.origin = undefined; d.confirmed = undefined; d.updatedAt = started;
    dropItem(itemIdOf(d.id)); keepDraft(d);
  };
  const withdraw = (d: Draft) => {
    if (d.status !== 'withdrawn') run.totals.withdrawn = (run.totals.withdrawn ?? 0) + 1;
    d.status = 'withdrawn'; d.confirmed = undefined; d.updatedAt = started; dropItem(itemIdOf(d.id)); keepDraft(d);
  };
  const saysOf = (i: DraftItem, title?: string): Says => ({ title, start: i.start, end: i.end, placeName: i.placeName, address: i.address, town: i.town, lat: i.lat, lng: i.lng, price: i.price, ageMin: i.ageMin, ageMax: i.ageMax });
  /** What this page says now; the editor sees it next to the draft. A page that is no longer read has nothing to say about "now". */
  const heard = (d: Draft, src: SourceRef) => { d.sources = d.sources.some((x) => x.url === src.url) ? d.sources.map((x) => (x.url === src.url ? src : x)) : [...d.sources, src]; d.sources = d.sources.filter((x) => x === src || active.has(x.url)); };
  /** Does this page say something else than when an editor decided? `same`: a page that is new for this event says what the draft says. */
  const isNews = (d: Draft, url: string, facts: string, same: boolean) => {
    if (!d.decided) return true;
    const agrees = (x: string) => x === facts || x === cancelledFacts(facts);
    if (url in d.decided ? agrees(d.decided[url]) : same || Object.values(d.decided).some(agrees)) { d.decided[url] = facts; return false; } // "cancelled" taken back: said again, it is news
    return true;
  };
  /** Every page that lists it says again what it said when the editor decided. */
  const backAgain = (d: Draft) => d.sources.every((x) => !x.facts || d.decided?.[x.url] === x.facts);
  /** Two pages read this morning that name another day, time or place. Once asked, it stays until all pages were read again and agree. */
  const disagree = (d: Draft) => {
    const all = d.sources.filter((x) => active.has(x.url) && x.says && !x.facts?.startsWith(cancelledFacts(''))), fresh = all.filter((x) => x.fetchedAt === started);
    return (asked(d, 'disagree') && fresh.length < all.length) || fresh.some((a, n) => fresh.slice(n + 1).some((b) => !agree(a.says!, b.says!)));
  };
  // Whatever an older version or an interrupted run left behind: only published drafts are public.
  for (const id of [...items.keys()]) { const d = drafts.get(id.replace(/^s-/, '')); if (d && d.status !== 'published') dropItem(id); }

  /** Keeps published items from this page marked as checked today: the page is still there. */
  const refreshFreshness = async (url: string) => {
    for (const it of items.values()) if ((it.sources ?? [it.sourceUrl]).includes(url) && it.lastChecked !== today) { keepItem({ ...it, lastChecked: today }); run.totals.freshnessChecked += 1; }
    await save();
  };

  /**
   * A feed lists everything that is coming, so what is no longer in it was cancelled or moved: families must not go.
   * When most of it is gone at once without a word something is wrong with the feed: nothing is taken off, and the dashboard says so.
   * (Events that say "cancelled" are handled before this, however many they are.)
   */
  const withdrawMissing = (url: string, seen: Set<string>, r: SourceResult) => {
    // As the feed said it, not as an editor corrected it: a feed drops what is over by its own dates.
    const until = (d: Draft) => d.sources.find((x) => x.url === url)?.until ?? untilOf(d.item);
    const known = [...drafts.values()].filter((d) => (d.status === 'published' || d.status === 'pending')
      && d.sources.some((x) => x.url === url) && !(d.edited && d.decided?.[url] === GONE) && // an editor published it although it was gone
      (d.item.type === 'place' || until(d) > started));
    const gone = known.filter((d) => !seen.has(d.id));
    if (gone.length >= (pc.missing_guard_min ?? 5) && gone.length > known.length * (pc.missing_guard_share ?? 0.5)) { r.status = 'error'; r.error = `${gone.length} of ${known.length} are suddenly missing; nothing was taken off`; return; }
    for (const d of gone) {
      const left = d.sources.filter((x) => x.url !== url && active.has(x.url)), it = items.get(itemIdOf(d.id));
      if (!left.length) { d.sources = d.sources.map((x) => (x.url === url ? { ...x, facts: GONE } : x)); withdraw(d); continue; }
      d.sources = left; if (it) keepItem({ ...it, sources: left.map((x) => x.url) }); keepDraft(d);
    }
  };

  /** A page that said "cancelled" and no longer lists the event cannot take it back. If another page lists it as usual, the editor is asked. */
  const forgetCancelled = (url: string, seen: Set<string>) => {
    for (const d of drafts.values()) {
      if (!d.cancelledBy?.includes(url) || seen.has(d.id) || d.status === 'rejected') continue;
      if (!d.sources.some((x) => x.url !== url && active.has(x.url) && x.facts && x.facts !== GONE && !x.facts.startsWith(cancelledFacts('')))) continue;
      d.cancelledBy = d.cancelledBy.filter((x) => x !== url); d.sources = d.sources.filter((x) => x.url !== url);
      if (d.cancelledBy.length) { keepDraft(d); continue; }
      delete d.cancelledBy; d.held = true; askEditor(d, 'split');
    }
  };

  /**
   * Past events leave the queue the next day, and the site's archive after config freshness.hide_after_days.
   * Past for the editor and for every source: a refused event that moved to next week must stay refused.
   * And not on a day its feed could not be read: it may have moved.
   * What an editor decided is remembered for months: a postponed event often gets its new date after the old one.
   */
  const inFile = new Set(Object.values(file.areas).flatMap((l) => l ?? []).map((x) => x?.id));
  const forgetPast = (sourceIds: Set<string>, unread: Set<string>) => {
    for (const d of [...drafts.values()]) {
      const day = lastDay(d);
      if (d.item.type !== 'event' || !day || day >= today || !(d.sources.some((x) => sourceIds.has(x.sourceId)) || (daily && !d.sources.some((x) => inFile.has(x.sourceId)))) || d.sources.some((x) => unread.has(x.url))) continue;
      if (d.status === 'published' && daysBetween(day, today) <= site.freshness.hide_after_days) continue;
      if ((d.status === 'rejected' || d.edited || d.held) && daysBetween(day, today) <= (pc.keep_decisions_days ?? 180)) {
        if (d.status === 'rejected' || d.status === 'withdrawn') continue;
        d.status = 'withdrawn'; keepDraft(d); if (items.has(itemIdOf(d.id))) dropItem(itemIdOf(d.id)); // out of the queue
        continue;
      }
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
    const structured = s.type !== 'web';
    const cache = await getPageCache(s.url);
    if (s.type === 'overpass' && cache && daysBetween(cache.fetchedAt.slice(0, 10), today) < (s.refresh_days ?? 7)) { r.status = 'not-due'; continue; }
    const allowed = await fetcher.isAllowed(s.url);
    let page = allowed ? await fetcher.page(s.type === 'overpass' ? `${s.url}?data=${encodeURIComponent(overpassQuery(area.name))}` : s.url) : { ok: false as const, error: 'refused by robots.txt' };
    // The public OpenStreetMap service refuses some servers. Until it has answered once, the checked-in copy is used, with its own date.
    const copyOf = !page.ok && s.type === 'overpass' && !cache && extract.area === opts.area ? extract.date : null;
    if (copyOf && !page.ok) { r.error = `using the copy of ${copyOf} (live service: ${page.error})`; page = { ok: true, html: JSON.stringify(extract) }; }
    if (!page.ok) { r.status = allowed ? 'error' : 'blocked-robots'; r.error = allowed ? page.error : undefined; continue; }
    run.totals.fetched += 1;
    const text = structured ? page.html : htmlToText(page.html, pc.max_page_chars);
    const h = hash(text);
    if (cache?.hash === h) {
      r.status = 'unchanged'; run.totals.unchanged += 1;
      // Structured sources cost nothing to read again, and the owner may have changed the publishing rule since.
      if (!structured) { await refreshFreshness(s.url); continue; }
    } else run.totals.changed += 1;

    // Structured official feeds: facts come straight from the feed, no AI involved.
    let candidates: { v: Verified; excerpt: string; key?: string; feedId?: string; facts?: string }[];
    const seen = new Set<string>();
    const keyOf = (v: Verified, title = firstText(v.item.title)) => dedupeKey({ title, start: v.item.start ?? null, placeName: v.item.placeName ?? null, town: v.item.town });
    const present = new Set<string>(); // numbers this feed lists now, cancelled ones too
    const byKey = new Map([...drafts.values()].map((d) => [d.key, d]));
    const byFeedId = new Map([...drafts.values()].flatMap((d) => (d.feedIds ?? []).map((g) => [g, d] as const)));
    const feedIdOf = (f: FeedItem) => eventNumber(host, f.guid);
    const seconds: { number: string; facts: string; first: string[] }[] = [];
    let model = 'feed';
    if (s.type === 'rss') {
      const all = parseRss(text);
      if (!all.length) { r.status = 'error'; r.error = 'the feed is empty'; continue; }
      for (const f of all) if (f.guid) present.add(feedIdOf(f)!);
      const excerptOf = (f: FeedItem) => `${f.title}\n${whenText(f)}\n${f.lloc}\n\n${f.description}`.slice(0, 6000);
      for (const f of all) {
        const { item } = feedToDraft(f, { now: '', places: [], defaultTown: area.name });
        const n = norm(f.lloc);
        if (n && item?.lat != null && item.lng != null && !venues.has(n)) venues.set(n, { id: n, name: f.lloc, aliases: [], address: '', lat: item.lat, lng: item.lng });
      }
      const listedAs = new Map<string, string[]>(); // title, time and place -> the numbers this feed lists as taking place
      for (const f of all) {
        if (!f.guid || isCancelled(f.title)) continue;
        const { item } = feedToDraft({ ...f, title: '-' }, { now: '', places: [], defaultTown: area.name }); if (!item) continue;
        const key = keyOf({ item } as Verified, withoutCancelled(f.title)); listedAs.set(key, [...(listedAs.get(key) ?? []), feedIdOf(f)!]);
      }
      for (const f of all.filter((x) => isCancelled(x.title))) {
        const v = feedToDraft({ ...f, title: '-' }, { now: '', places: [], defaultTown: area.name }), item = v.item;
        const own = byFeedId.get(feedIdOf(f) ?? ''), like = !own && item ? byKey.get(keyOf({ item } as Verified, withoutCancelled(f.title))) : undefined;
        const d = own ?? (f.guid && like?.feedIds?.some((g) => present.has(g)) ? undefined : like); // an event this feed also lists is another one
        run.totals.extracted += 1; r.extracted += 1; run.totals.rejected += 1; r.rejected += 1;
        const first = item && f.guid ? listedAs.get(keyOf({ item } as Verified, withoutCancelled(f.title))) : undefined;
        if (first) seconds.push({ number: feedIdOf(f)!, facts: factsOf(f), first });
        if (!d) continue;
        seen.add(d.id);
        const facts = cancelledFacts(factsOf(f));
        heard(d, { sourceId: s.id, url: s.url, excerpt: excerptOf(f), fetchedAt: started, facts, ...(item && { says: saysOf(item) }), until: item ? untilOf(item) : untilOf(d.item) });
        keepDraft(d);
        d.cancelledBy = [...new Set([...(d.cancelledBy ?? []), s.url])];
        if (d.confirmed && d.decided?.[s.url] === facts) continue; // an editor read this and checked with the organiser
        if (d.status !== 'rejected') withdraw(d);
      }
      const listed = all.filter((x) => !isCancelled(x.title)), families = new Set(forFamilies(listed, s));
      const known = (f: FeedItem) => byFeedId.get(feedIdOf(f) ?? '');
      // The words in config/sources.yaml decide which new events come in. One we know by its number is always read: it may have moved.
      candidates = listed.filter((f) => families.has(f) || known(f)).map((f) => {
        const venue = venues.get(norm(f.lloc)), d = known(f);
        const keepPast = !!d?.edited && untilOf(d.item).slice(0, 10) >= today; // corrected to a later day: still listen to its source
        const v = feedToDraft(f, { now: started, places: venue ? [venue, ...places] : places, defaultTown: area.name, keepPast });
        if (!families.has(f) && !d?.sources.some((x) => x.url !== s.url && active.has(x.url))) v.issues.push(WORDS);
        return { feedId: feedIdOf(f), v, excerpt: excerptOf(f), facts: factsOf(f) };
      });
    } else if (s.type === 'overpass') {
      model = 'openstreetmap';
      let found;
      try { found = osmPlaces(JSON.parse(text).elements, { now: copyOf ?? started, town: area.name, nearKm: pc.playground_near_km, sameKm: pc.same_place_km }); } catch { found = null; }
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

    for (const { v, excerpt, key: own, feedId, facts } of candidates) {
      run.totals.extracted += 1; r.extracted += 1;
      if (v.rejectReason) { run.totals.rejected += 1; r.rejected += 1; continue; }
      const key = own ?? keyOf(v);
      const src: SourceRef = { sourceId: s.id, url: s.url, excerpt, fetchedAt: started, ...(facts && { facts, says: saysOf(v.item, firstText(v.item.title)), until: untilOf(v.item) }), asks: v.issues.filter((x) => x.startsWith(ASK)) };
      // Its number first; then the same title, time and place, unless this feed lists that one too, or it moved today: two entries are two events.
      const twin = byKey.get(key), other = twin && (twin.key !== key || (!!feedId && twin.feedIds?.some((g) => g !== feedId && present.has(g))));
      const d = (feedId && byFeedId.get(feedId)) || (other ? undefined : twin);
      if (!d) {
        const plain = draftIdOf(key), id = drafts.has(plain) ? draftIdOf(`${key}|${feedId}`) : plain;
        const fresh: Draft = { id, key, status: 'pending', item: { ...v.item, id }, evidence: v.evidence, issues: v.issues, confidence: v.confidence, model, sources: [src], runId: run.runId, createdAt: started, updatedAt: started, ...(feedId && { feedIds: [feedId] }) };
        // Just like one an editor refused or took off: the same answer, or at least the same question.
        if (other && twin.key === key && twin.status === 'rejected') { fresh.status = 'rejected'; fresh.rejectReason = twin.rejectReason; }
        else if (other && twin.key === key && twin.held) fresh.held = true;
        seen.add(id); byKey.set(key, fresh); if (feedId) byFeedId.set(feedId, fresh);
        if (fresh.status === 'rejected') { keepDraft(fresh); run.totals.skipped += 1; continue; }
        if (publishesItself(fresh)) publish(fresh, r);
        else { keepDraft(fresh); run.totals.queued += 1; r.queued += 1; }
        continue;
      }
      seen.add(d.id);
      heard(d, src);
      if (feedId && !d.feedIds?.includes(feedId)) { d.feedIds = [...(d.feedIds ?? []), feedId]; byFeedId.set(feedId, d); }
      keepDraft(d);
      run.totals.skipped += 1;
      const still = d.cancelledBy?.filter((x) => x !== s.url && active.has(x));
      if (still?.length) { d.cancelledBy = still; if (!d.confirmed) continue; } // that page has not heard yet
      else {
        // The page that said "cancelled" is no longer read: that is not the same as taking it back.
        if (d.status !== 'published' && d.cancelledBy?.some((x) => x !== s.url && !active.has(x))) ask(d, 'split');
        delete d.cancelledBy; delete d.confirmed;
      }
      if (d.status !== 'published' || !d.edited) askWhatTextsSay(d);
      if (d.status === 'rejected') continue; // rejected before: never re-queued
      if (!d.edited) { d.key = key; byKey.set(key, d); d.item = { ...v.item, id: d.id }; d.evidence = v.evidence; d.issues = [...v.issues.filter((x) => !x.startsWith(ASK)), ...d.issues.filter((x) => x.startsWith(ASK))]; if (disagree(d)) ask(d, 'disagree'); else answer(d, 'disagree'); d.confidence = d.status === 'pending' ? Math.max(d.confidence, v.confidence) : v.confidence; d.model = model; }
      else if (facts && isNews(d, s.url, facts, key === d.key && !v.issues.some((x) => x.startsWith(ASK)))) {
        const how = differences(d).length ? 'compare both versions' : d.read?.[s.url] === excerpt ? 'the point on the map moved a little' : 'only the text is different, the new part is marked';
        askEditor(d, 'changed', `: ${how}`);
        continue;
      }
      else if (d.status === 'pending' && asked(d, 'changed') && backAgain(d)) ask(d, 'changed', ', and back again');
      if (d.status === 'published') {
        const it = items.get(itemIdOf(d.id));
        // Untouched by an editor: day, time, price or link follow the source. Otherwise only "checked today".
        if (d.origin === 'auto' && fine(d)) keepItem(itemOf(d, 'auto', started));
        else if (d.origin === 'auto' && structured) askEditor(d);
        else if (it || d.item.lat != null) keepItem({ ...(it ?? itemOf(d, d.origin ?? 'editor', started)), lastChecked: v.item.lastChecked, sources: d.sources.map((x) => x.url) }); // missing: a click that stopped half-way
        continue;
      }
      d.updatedAt = started; d.runId = run.runId;
      if (publishesItself(d)) { run.totals.skipped -= 1; publish(d, r); continue; }
      if (d.status === 'withdrawn' && d.edited) askEditor(d, 'back');
      d.status = 'pending';
    }
    // The town hall wrote the cancellation as a second entry and left the first one listed: the editor decides (Assel, 28 Dec 2026).
    for (const x of seconds) for (const d of new Set(x.first.map((n) => byFeedId.get(n)))) {
      if (!d || d.second?.[x.number] === x.facts) continue;
      d.second = { ...d.second, [x.number]: x.facts };
      if (d.status === 'rejected' || d.status === 'withdrawn') { ask(d, 'second'); keepDraft(d); continue; } // for an editor who changes their mind
      d.held = true; askEditor(d, 'second');
    }
    if (structured) { withdrawMissing(s.url, seen, r); if (r.status !== 'error') forgetCancelled(s.url, seen); }
    await save();
    if (!copyOf) await savePageCache({ url: s.url, hash: h, fetchedAt: started });
  }
  forgetPast(new Set(sources.map((s) => s.id)), new Set(run.sources.filter((r) => r.status === 'error' || r.status === 'blocked-robots').map((r) => r.url)));
  if (daily) {
    for (const d of drafts.values()) {
      const read = d.sources.filter((x) => active.has(x.url)), off = !read.length;
      if (!off && read.length < d.sources.length) { d.sources = read; keepDraft(d); } // also when the page that is left could not be read today
      if (!off && d.unread) { delete d.unread; answer(d, 'unread'); keepDraft(d); }
      if (!off || d.unread) continue;
      d.unread = true;
      if (d.status === 'rejected' || d.status === 'withdrawn') { keepDraft(d); continue; }
      askEditor(d, 'unread');
    }
  }
  await save();
  run.costEur = Math.round(run.costEur * 10000) / 10000;
  run.finishedAt = opts.now ?? now();
  await saveRun(run);
  return run;
}
