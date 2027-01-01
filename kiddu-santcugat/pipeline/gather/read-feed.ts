import type { DraftItem, Says } from '../../lib/contexts/gathering/domain/draft';
import { ask } from '../../lib/contexts/gathering/domain/questions';
import { norm } from '../../lib/contexts/gathering/domain/venues';
import { cancelledFacts, eventNumber, factsOf, feedToDraft, isCancelled, parseRss, untilOf, whenText, withoutCancelled, WORDS, type FeedItem } from '../feeds';
import { OUT } from './news';
import type { SourceDef } from './source-book';
import { keyOf, type Candidate, type Reading, type Run, type Visit } from './visit';

/** What a source said, to show next to what an editor wrote. */
export const saysOf = (i: DraftItem, title?: string): Says =>
  ({ title, start: i.start, end: i.end, placeName: i.placeName, address: i.address, town: i.town, lat: i.lat, lng: i.lng, price: i.price, ageMin: i.ageMin, ageMax: i.ageMax });

/** Where the map has a place. Its name, hours and age there are not compared: an editor corrects those by hand. */
export const isHere = (i: DraftItem): Says => ({ placeName: i.placeName, address: i.address, town: i.town, lat: i.lat, lng: i.lng });

/** Events of a feed that count for families, by their category or the words in their titles (config: types_with, titles_with, titles_without). */
function forFamilies(list: FeedItem[], s: SourceDef): FeedItem[] {
  const has = (title: string, words: string[]) => words.some((w) => ` ${norm(title)} `.includes(` ${norm(w)}`));
  return list.filter((f) => s.types_with?.some((t) => norm(t) === norm(f.tipus)) || ((s.titles_with ? has(f.title, s.titles_with) : !s.types_with) && !has(f.title, s.titles_without ?? [])));
}

const excerptOf = (f: FeedItem) => `${f.title}\n${whenText(f)}\n${f.lloc}\n\n${f.description}`.slice(0, 6000);

/** An official feed: facts come straight from it, no AI involved. Its cancellations are applied here; the rest becomes candidates. */
export function readFeed(run: Run, visit: Visit, text: string): Reading {
  const { source, result } = visit, { deps, report } = run;
  const all = parseRss(text);
  if (!all.length) { result.status = 'error'; result.error = 'the feed is empty'; return null; }
  for (const f of all) if (f.guid) visit.present.add(visit.feedIdOf(f)!);
  /** The facts of an entry on their own: also of past events and of those whose title says "cancelled". */
  const factsOnly = (f: FeedItem, title = f.title) => feedToDraft({ ...f, title }, { now: '', places: [], defaultTown: deps.areaName }).item as DraftItem | null;

  learnVenues(run, all, factsOnly);
  applyCancellations(run, visit, all, factsOnly);
  forgetOldSecondEntries(run, visit);

  const listed = all.filter((x) => !isCancelled(x.title)), families = new Set(forFamilies(listed, source));
  const known = (f: FeedItem) => visit.byFeedId.get(visit.feedIdOf(f) ?? '');
  const today = report.startedAt.slice(0, 10);
  // The words in config/sources.yaml decide which new events come in. One we know by its number is always read: it may have moved.
  const candidates = listed.filter((f) => families.has(f) || known(f)).map((f): Candidate => {
    const venue = run.learned.get(norm(f.lloc)), d = known(f);
    const keepPast = !!d?.edited && untilOf(d.item).slice(0, 10) >= today; // corrected to a later day: still listen to its source
    const v = feedToDraft(f, { now: report.startedAt, places: venue ? [venue, ...deps.venues] : deps.venues, defaultTown: deps.areaName, keepPast });
    if (!families.has(f)) v.issues.push(WORDS);
    return { feedId: visit.feedIdOf(f), v, excerpt: excerptOf(f), facts: factsOf(f) + (families.has(f) ? '' : OUT) };
  });
  return { candidates, model: 'feed' };
}

type FactsOnly = (f: FeedItem, title?: string) => DraftItem | null;

/** An event without a point gets the one of another event in the same venue. */
function learnVenues(run: Run, all: FeedItem[], factsOnly: FactsOnly) {
  for (const f of all) {
    const item = factsOnly(f), n = norm(f.lloc);
    if (n && item?.lat != null && item.lng != null && !run.learned.has(n)) run.learned.set(n, { id: n, name: f.lloc, aliases: [], address: '', lat: item.lat, lng: item.lng });
  }
}

const bare = (title: string) => ` ${withoutCancelled(title).replace(/\s+/g, ' ').trim()} `;
const dayOf = (i: DraftItem) => (i.start ?? '').slice(0, 10);
const timeOf = (i: DraftItem) => (i.start?.endsWith('T00:00') ? undefined : i.start);
const differ = (a?: string, b?: string) => !!a && !!b && a !== b;

/** Entries that say "cancelled": their event goes off, and a second entry about one that is still listed is noted for the editor. */
function applyCancellations(run: Run, visit: Visit, all: FeedItem[], factsOnly: FactsOnly) {
  const { report, ws, desk } = run, { source, result } = visit;
  const takesPlace = all.flatMap((f) => {
    const item = f.guid && !isCancelled(f.title) ? factsOnly(f, '-') : null;
    return item ? [{ number: visit.feedIdOf(f)!, title: bare(f.title), item }] : [];
  });
  for (const f of all.filter((x) => isCancelled(x.title))) {
    const item = factsOnly(f, '-'), own = visit.byFeedId.get(visit.feedIdOf(f) ?? '');
    const like = !own && item ? visit.byKey.get(keyOf(item, withoutCancelled(f.title))) : undefined;
    const d = own ?? (f.guid && like?.feedIds?.some((g) => visit.present.has(g)) ? undefined : like); // an event this feed also lists is another one
    report.totals.extracted += 1; result.extracted += 1; report.totals.rejected += 1; result.rejected += 1;

    // The same day, and one title contains the other: probably the event that is still listed (Assel, 28 Dec 2026).
    // An entry we already knew is its own event: then only when time and place do not tell them apart (two screenings on one day).
    const title = bare(f.title);
    const first = !item || !f.guid ? [] : takesPlace.filter((x) => dayOf(x.item) === dayOf(item) && (x.title.includes(title) || title.includes(x.title))
      && !(own && (differ(timeOf(x.item), timeOf(item)) || differ(norm(x.item.placeName ?? ''), norm(item.placeName ?? '')))));
    if (first.length) visit.seconds.push({ number: visit.feedIdOf(f)!, facts: factsOf(f), first: first.map((x) => x.number) });

    if (!d) continue;
    visit.seen.add(d.id);
    const facts = cancelledFacts(factsOf(f));
    desk.heard(d, { sourceId: source.id, url: source.url, excerpt: excerptOf(f), fetchedAt: report.startedAt, facts, ...(item && { says: saysOf(item) }), until: untilOf(item ?? d.item) });
    ws.keepDraft(d);
    d.cancelledBy = [...new Set([...(d.cancelledBy ?? []), source.url])];
    if (d.confirmed && d.decided?.[source.url] === facts) continue; // an editor read this and checked with the organiser
    if (d.status !== 'rejected') desk.withdraw(d);
  }
}

/** A second entry that is gone again is no longer a warning; if it comes back, that is news. */
function forgetOldSecondEntries(run: Run, visit: Visit) {
  const ofThisFeed = eventNumber(visit.host, 'x')!.slice(0, -1);
  for (const d of run.ws.drafts.values()) {
    const over = Object.keys(d.second ?? {}).filter((n) => n.startsWith(ofThisFeed) && !visit.seconds.some((x) => x.number === n));
    if (!over.length) continue;
    d.second = Object.fromEntries(Object.entries(d.second!).filter(([n]) => !over.includes(n)));
    run.ws.keepDraft(d);
  }
}

/** The town hall wrote the cancellation as a second entry and left the first one listed: the editor decides (Assel, 28 Dec 2026). */
export function askAboutSecondEntries(run: Run, visit: Visit) {
  for (const x of visit.seconds) {
    for (const d of new Set(x.first.map((n) => visit.byFeedId.get(n)))) {
      if (!d || d.second?.[x.number] === x.facts) continue;
      d.second = { ...d.second, [x.number]: x.facts };
      if (d.status === 'rejected' || d.status === 'withdrawn') { ask(d, 'second'); run.ws.keepDraft(d); continue; } // for an editor who changes their mind
      d.held = true; run.desk.askEditor(d, 'second');
    }
  }
}
