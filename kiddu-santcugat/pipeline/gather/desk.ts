import { itemIdOf, itemOf, hasSecondEntry, type Draft, type SourceRef, markPublished } from '../../lib/contexts/gathering/domain/draft';
import { answer, ask, type Question } from '../../lib/contexts/gathering/domain/questions';
import type { RunReport, SourceResult } from '../../lib/contexts/gathering/domain/run-report';
import { MENTIONED, WORDS } from '../feeds';
import type { GatherRules } from './ports';
import type { SourceBook } from './source-book';
import type { Workspace } from './workspace';

/** What the run itself may do with a draft: publish it, take it off, or put it on the editor's desk with a question. */
export class Desk {
  constructor(private readonly ws: Workspace, private readonly book: SourceBook, private readonly rules: GatherRules, private readonly run: RunReport) {}
  private get now() { return this.run.startedAt; }

  /** The owner's rule (config: publishing): only without open questions, and never what an editor changed or took off. */
  fine(d: Draft) { return !d.held && !d.edited && d.issues.length === 0 && d.confidence >= this.rules.minConfidence && d.item.lat != null; }
  publishesItself(d: Draft) { return this.rules.autoPublish && this.fine(d); }

  publish(d: Draft, r: SourceResult) {
    markPublished(d, 'auto', this.now);
    this.ws.keepItem(itemOf(d, 'auto', this.now)); this.ws.keepDraft(d);
    this.run.totals.published += 1; r.published += 1;
  }
  withdraw(d: Draft) {
    if (d.status !== 'withdrawn') this.run.totals.withdrawn = (this.run.totals.withdrawn ?? 0) + 1;
    d.status = 'withdrawn'; d.confirmed = undefined; d.updatedAt = this.now;
    this.ws.dropItem(itemIdOf(d.id)); this.ws.keepDraft(d);
  }
  /** Off the site until an editor has looked. Every open warning is listed, not only the new one. */
  askEditor(d: Draft, kind?: Question, more = '') {
    if (kind) {
      ask(d, kind, more);
      this.askWhatTextsSay(d);
      if (kind !== 'second' && hasSecondEntry(d)) ask(d, 'second');
    }
    if (d.status === 'published') this.run.totals.queued += 1;
    d.status = 'pending'; d.origin = undefined; d.confirmed = undefined; d.updatedAt = this.now;
    this.ws.dropItem(itemIdOf(d.id)); this.ws.keepDraft(d);
  }

  /** What the texts of all its pages raise together; when none is read any more, what they last said. */
  askWhatTextsSay(d: Draft) {
    const read = d.sources.filter((x) => this.book.isRead(x.url) || this.book.isFeed(d, x)); // the feed's last words count, also while it is off
    d.issues = [...new Set([...d.issues.filter((x) => x !== MENTIONED && x !== WORDS), ...(read.length ? read : d.sources).flatMap((x) => x.asks ?? [])])];
  }
  /** Its source is switched on again. What an editor published went off meanwhile, and only an editor puts it back. */
  readAgain(d: Draft) {
    delete d.unread; answer(d, 'unread');
    if (d.status === 'pending' && d.edited) ask(d, 'reread');
    this.ws.keepDraft(d);
  }
  /** What this page says now; the editor sees it next to the draft. A page that is no longer read has nothing to say about "now". */
  heard(d: Draft, src: SourceRef) {
    const all = d.sources.some((x) => x.url === src.url) ? d.sources.map((x) => (x.url === src.url ? src : x)) : [...d.sources, src];
    d.sources = all.filter((x) => x === src || this.book.isRead(x.url) || (!src.facts && this.book.isFeed(d, x)));
    if (this.book.isWebPage(src.url)) return;
    answer(d, 'gone'); answer(d, 'web');
    if (d.unread) this.readAgain(d);
  }
}
