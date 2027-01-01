import { draftIdOfItem, itemIdOf, lastDay, type Draft, type SourceRef } from '../../lib/contexts/gathering/domain/draft';
import { answer, ask } from '../../lib/contexts/gathering/domain/questions';
import { daysBetween } from '../../lib/time';
import { GONE, untilOf } from '../feeds';
import type { Run, Visit } from './visit';

/** What the run does with events that no source mentions: dropped by their feed, over, or no longer read by anyone. */

/** Whatever an older version or an interrupted run left behind: only published drafts are public. */
export function hideUndecided({ ws }: Run) {
  for (const id of [...ws.items.keys()]) {
    const d = ws.drafts.get(draftIdOfItem(id));
    if (d && d.status !== 'published') ws.dropItem(id);
  }
}

/** The feed of a town is one source, whatever its address: what was read and decided at the old one counts at the new one. */
export function followMovedFeeds({ ws, book, report }: Run) {
  for (const { feed, elsewhere } of book.feeds()) {
    for (const d of ws.drafts.values()) {
      const old = d.sources.filter((x) => book.isFeed(d, x) && !book.isRead(x.url) && !elsewhere(x));
      if (!old.length) continue;
      const last = d.sources.find((x) => x.url === feed.url) ?? { ...old[old.length - 1], sourceId: feed.id, url: feed.url!, moved: report.startedAt.slice(0, 10) };
      d.sources = [last, ...d.sources.filter((x) => x !== last && !old.includes(x))];
      const urls = old.map((x) => x.url);
      const rename = (m?: Record<string, string>) => m && Object.fromEntries(Object.entries(m).map(([u, v]) => [urls.includes(u) ? feed.url! : u, v]));
      d.decided = rename(d.decided); d.read = rename(d.read);
      ws.keepDraft(d);
    }
  }
}

/** Keeps published items from this page marked as checked today: the page is still there. */
export async function refreshFreshness({ ws, report }: Run, url: string) {
  const today = report.startedAt.slice(0, 10);
  for (const it of ws.items.values()) {
    if (!(it.sources ?? [it.sourceUrl]).includes(url) || it.lastChecked === today) continue;
    ws.keepItem({ ...it, lastChecked: today });
    report.totals.freshnessChecked += 1;
  }
  await ws.save();
}

/**
 * A feed lists everything that is coming, so what is no longer in it was cancelled or moved: families must not go.
 * When most of it is gone at once without a word something is wrong with the feed: nothing is taken off, and the dashboard says so.
 * (Events that say "cancelled" are handled before this, however many they are.)
 */
export function withdrawMissing({ ws, desk, book, report, deps }: Run, { source: { url }, seen, result }: Visit) {
  const now = report.startedAt, { missingGuardMin, missingGuardShare } = deps.rules;
  const here = (d: Draft) => d.sources.find((x) => x.url === url);
  const markGone = (d: Draft) => { d.sources = d.sources.map((x) => (x.url === url ? { ...x, facts: GONE } : x)); };
  // As the feed said it, not as an editor corrected it: a feed drops what is over by its own dates.
  const until = (d: Draft) => here(d)?.until ?? untilOf(d.item);
  const upcoming = [...ws.drafts.values()].filter((d) => (d.status === 'published' || d.status === 'pending') && here(d)
    && !(d.edited && d.decided?.[url] === GONE) // an editor published it although it was gone
    && (d.item.type === 'place' || until(d) > now));

  // Not listed at the feed's new address: nobody knows whether it was cancelled or only does not belong there. The editor is asked.
  const moved = (d: Draft) => d.sources.some((x) => x.url === url && x.moved);
  const known = upcoming.filter((d) => !moved(d) && here(d)!.facts !== GONE); // already asked: counts no more
  for (const d of upcoming.filter((x) => moved(x) && !seen.has(x.id))) {
    d.sources = d.sources.map((x) => (x.url === url ? { ...x, facts: GONE, moved: undefined } : x));
    if (d.unread) { delete d.unread; answer(d, 'unread'); }
    desk.askEditor(d, 'gone');
  }

  const gone = known.filter((d) => !seen.has(d.id));
  if (gone.length >= missingGuardMin && gone.length > known.length * missingGuardShare) {
    result.status = 'error'; result.error = `${gone.length} of ${known.length} are suddenly missing; nothing was taken off`;
    return;
  }
  // Refused before: nothing to take off, but an editor who changes their mind must know.
  for (const d of ws.drafts.values()) {
    const x = here(d);
    if (d.status !== 'rejected' || !x || x.facts === GONE || seen.has(d.id) || until(d) <= now) continue;
    d.sources = d.sources.map((y) => (y === x ? { ...y, facts: GONE } : y)); ask(d, 'gone'); ws.keepDraft(d);
  }
  for (const d of gone) {
    const left = d.sources.filter((x) => x.url !== url && book.isRead(x.url));
    if (!left.length) { markGone(d); desk.withdraw(d); continue; }
    d.held = true; desk.askEditor(d, 'split'); d.sources = left; // a web page is not proof that it still takes place
  }
}

/**
 * Past events leave the queue the next day, and the site's archive after config freshness.hide_after_days.
 * Past for the editor and for every source: a refused event that moved to next week must stay refused.
 * And not on a day its feed could not be read: it may have moved.
 * What an editor decided is remembered for months: a postponed event often gets its new date after the old one.
 */
export function forgetPast({ ws, book, report, deps }: Run, sourceIds: Set<string>, notRead: Set<string>, daily: boolean) {
  const today = report.startedAt.slice(0, 10), { hideAfterDays, keepDecisionsDays } = deps.rules;
  for (const d of [...ws.drafts.values()]) {
    const day = lastDay(d), ago = () => daysBetween(day, today), itemId = itemIdOf(d.id);
    const ours = d.sources.some((x) => sourceIds.has(x.sourceId)) || (daily && !d.sources.some((x) => book.hasId(x.sourceId)));
    if (d.item.type !== 'event' || !day || day >= today || !ours || d.sources.some((x) => notRead.has(x.url))) continue;
    if (d.status === 'published' && ago() <= hideAfterDays) continue;
    if ((d.status === 'rejected' || d.edited || d.held) && ago() <= keepDecisionsDays) {
      if (d.status === 'rejected' || d.status === 'withdrawn') continue;
      d.status = 'withdrawn'; ws.keepDraft(d); // out of the queue
    } else ws.forgetDraft(d.id);
    if (ws.items.has(itemId)) ws.dropItem(itemId);
  }
}

/**
 * Events whose sources are all switched off go to the editor once, because nobody would notice a cancellation. So do those of a feed whose new
 * address is still not read after a full day: until then it is like any bad morning. (Not at the first try: the town hall refuses the site's own
 * servers, so the site's run fails every night, and the one that succeeds comes later. See docs/ADMIN.md.)
 */
export function askAboutUnread({ ws, desk, book, report, deps }: Run) {
  const today = report.startedAt.slice(0, 10);
  for (const d of ws.drafts.values()) {
    const neverRead = (x: SourceRef) => !!x.moved && (d.unread || x.moved === true || daysBetween(x.moved, today) > deps.rules.newAddressDays);
    // A web page is read by hand, now and then: without the feed nobody notices a cancellation.
    const feed = d.sources.filter((x) => book.isFeed(d, x)), off = !(feed.length ? feed : d.sources).some((x) => book.isRead(x.url) && !neverRead(x));
    const read = d.sources.filter((x) => book.isRead(x.url) || feed.includes(x));
    if (read.length && read.length < d.sources.length) { d.sources = read; ws.keepDraft(d); }
    if (!off && d.unread) desk.readAgain(d); // switched on, but not read this morning
    if (!off || d.unread || (d.item.type === 'event' && lastDay(d) < today)) continue; // over: nothing to notice any more
    d.unread = true;
    if (d.status === 'rejected' || d.status === 'withdrawn') { ws.keepDraft(d); continue; }
    desk.askEditor(d, 'unread');
  }
}
