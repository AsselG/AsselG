import { differences } from '../../lib/contexts/gathering/domain/differences';
import { draftIdOf, firstText, itemIdOf, itemOf, type Draft, type SourceRef } from '../../lib/contexts/gathering/domain/draft';
import { ask, asked, isQuestion } from '../../lib/contexts/gathering/domain/questions';
import { GONE, untilOf } from '../feeds';
import { backAgain, isNews, OUT } from './news';
import { isHere, saysOf } from './read-feed';
import { keyOf, type Candidate, type Run, type Visit } from './visit';

/** Brings one candidate together with what we already know: a new draft, an update, a question for the editor, or nothing. */
export function reconcile(run: Run, visit: Visit, c: Candidate, model: string) {
  const { report } = run, { source, result } = visit, { v, feedId, facts } = c;
  report.totals.extracted += 1; result.extracted += 1;
  if (v.rejectReason) { report.totals.rejected += 1; result.rejected += 1; return; }
  const key = c.key ?? keyOf(v.item);
  const src: SourceRef = {
    sourceId: source.id, url: source.url, excerpt: c.excerpt, fetchedAt: report.startedAt,
    ...(facts && { facts, says: saysOf(v.item, firstText(v.item.title)), until: untilOf(v.item) }), ...(source.type === 'overpass' && { says: isHere(v.item) }), asks: v.issues.filter(isQuestion),
  };
  // Its number first; then the same title, time and place, unless this feed lists that one too, or it moved today: two entries are two events.
  const twin = visit.byKey.get(key);
  const other = twin && (twin.key !== key || (!!feedId && twin.feedIds?.some((g) => g !== feedId && visit.present.has(g)))) ? twin : undefined;
  const d = (feedId && visit.byFeedId.get(feedId)) || (other ? undefined : twin);
  if (d) update(run, visit, c, d, src, key, model);
  else create(run, visit, c, src, key, model, other?.key === key ? other : undefined);
}

/** `alike`: another event with the same title, time and place. */
function create(run: Run, visit: Visit, { v, feedId }: Candidate, src: SourceRef, key: string, model: string, alike?: Draft) {
  const { report, ws, desk, book } = run, { result } = visit, now = report.startedAt;
  const plain = draftIdOf(key), id = ws.drafts.has(plain) ? draftIdOf(`${key}|${feedId}`) : plain;
  const d: Draft = {
    id, key, status: 'pending', item: { ...v.item, id }, evidence: v.evidence, issues: v.issues, confidence: v.confidence, model, sources: [src],
    runId: report.runId, createdAt: now, updatedAt: now, ...(feedId && { feedIds: [feedId] }),
  };
  // Just like one an editor refused or took off: the same answer, or at least the same question.
  if (alike?.status === 'rejected') { d.status = 'rejected'; d.rejectReason = alike.rejectReason; }
  else if (alike?.held) d.held = true;
  visit.seen.add(id); visit.byKey.set(key, d); if (feedId) visit.byFeedId.set(feedId, d);

  if (d.status === 'rejected') { ws.keepDraft(d); report.totals.skipped += 1; return; }
  if (visit.source.type === 'web' && book.townHasFeed) ask(d, 'web');
  if (desk.publishesItself(d)) { desk.publish(d, result); return; }
  ws.keepDraft(d); report.totals.queued += 1; result.queued += 1;
}

function update(run: Run, visit: Visit, { v, excerpt, feedId, facts }: Candidate, d: Draft, src: SourceRef, key: string, model: string) {
  const { report, ws, desk, book } = run, { source, result } = visit, now = report.startedAt, isWeb = source.type === 'web';
  visit.seen.add(d.id);
  desk.heard(d, src);
  if (feedId && !d.feedIds?.includes(feedId)) { d.feedIds = [...(d.feedIds ?? []), feedId]; visit.byFeedId.set(feedId, d); }
  ws.keepDraft(d);
  report.totals.skipped += 1;

  // An event the feed knows: a web page may be behind, so it changes nothing. Only when the feed dropped it, the editor is told that it is still there.
  if (isWeb && d.sources.some((x) => x !== src && book.isFeed(d, x))) {
    const dropped = d.sources.some((x) => x.facts === GONE);
    if (dropped && !asked(d, 'split') && d.status !== 'rejected' && !(d.status === 'published' && d.edited)) { d.held = true; desk.askEditor(d, 'split'); }
    return;
  }
  delete d.cancelledBy; delete d.confirmed;
  if (d.status !== 'published' || !d.edited) desk.askWhatTextsSay(d);
  if (d.status === 'rejected') return; // rejected before: never re-queued

  if (!d.edited) {
    // Untouched by an editor: it follows its source.
    d.key = key; visit.byKey.set(key, d);
    d.item = { ...v.item, id: d.id }; d.evidence = v.evidence;
    d.issues = [...v.issues.filter((x) => !isQuestion(x)), ...d.issues.filter(isQuestion)];
    d.confidence = d.status === 'pending' ? Math.max(d.confidence, v.confidence) : v.confidence;
    d.model = model;
    if (isWeb && book.townHasFeed && d.status !== 'published') ask(d, 'web');
  } else if (facts && isNews(d, source.url, facts)) {
    desk.askEditor(d, 'changed', `: ${whatChanged(run, d, source.url, facts, excerpt)}`);
    return;
  } else if (d.status === 'pending' && asked(d, 'changed') && backAgain(d)) ask(d, 'changed', ', and back again');

  if (d.status === 'published') { refreshPublished(run, d, v.item.lastChecked, source.type !== 'web'); return; }
  d.updatedAt = now; d.runId = report.runId;
  if (desk.publishesItself(d)) { report.totals.skipped -= 1; desk.publish(d, result); return; }
  if (d.status === 'withdrawn' && d.edited) desk.askEditor(d, 'back');
  d.status = 'pending';
}

function whatChanged(run: Run, d: Draft, url: string, facts: string, excerpt: string): string {
  if (facts === `${d.decided?.[url]}${OUT}`) return 'it left the filter of this feed';
  if (differences(d, run.deps.venues).length) return 'compare both versions';
  return d.read?.[url] === excerpt ? 'the point on the map moved a little' : 'only the text is different, the new part is marked';
}

/** Untouched by an editor: day, time, price or link follow the source. Otherwise only "checked today". */
function refreshPublished({ report, ws, desk }: Run, d: Draft, lastChecked: string, structured: boolean) {
  const now = report.startedAt, item = ws.items.get(itemIdOf(d.id));
  if (d.origin === 'auto' && desk.fine(d)) ws.keepItem(itemOf(d, 'auto', now));
  else if (d.origin === 'auto' && structured) desk.askEditor(d);
  // No item: a click that stopped half-way.
  else if (item || d.item.lat != null) ws.keepItem({ ...(item ?? itemOf(d, d.origin ?? 'editor', now)), lastChecked, sources: d.sources.map((x) => x.url) });
}
