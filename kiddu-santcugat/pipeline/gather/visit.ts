import { dedupeKey, firstText, type Draft, type DraftItem } from '../../lib/contexts/gathering/domain/draft';
import type { RunReport, SourceResult } from '../../lib/contexts/gathering/domain/run-report';
import type { Place } from '../../lib/contexts/gathering/domain/venues';
import { eventNumber, type FeedItem } from '../feeds';
import type { Verified } from '../verify';
import type { Desk } from './desk';
import type { GatherDeps } from './ports';
import type { SourceBook, SourceDef } from './source-book';
import type { Workspace } from './workspace';

/** What all steps of one run share. */
export interface Run {
  deps: GatherDeps; report: RunReport; ws: Workspace; book: SourceBook; desk: Desk;
  /** Places learned from other events in the feeds, by name. */
  learned: Map<string, Place>;
  /** AI spend this month, this run included (euros). */
  spent: number;
}

/** One event or place as a source gives it, after our own checks. */
export interface Candidate {
  v: Verified; excerpt: string;
  /** Its own key, when title, time and place do not identify it (map places). */
  key?: string;
  /** The feed's number and fingerprint. */
  feedId?: string; facts?: string;
}
/** A second entry that says "cancelled", with the numbers of the events it is probably about. */
export interface SecondEntry { number: string; facts: string; first: string[] }
/** What a source answered: candidates, or the end of this visit (the reason is in the source's result). */
export type Reading = { candidates: Candidate[]; model: string } | null;

/** One source in one run: what it lists, and how its entries find the drafts we already have. */
export class Visit {
  /** Drafts this source mentions today. */
  readonly seen = new Set<string>();
  /** Numbers this feed lists now, cancelled ones too. */
  readonly present = new Set<string>();
  readonly seconds: SecondEntry[] = [];
  readonly byKey: Map<string, Draft>;
  readonly byFeedId: Map<string, Draft>;

  constructor(readonly source: SourceDef & { url: string }, readonly host: string, readonly result: SourceResult, drafts: Iterable<Draft>) {
    const all = [...drafts];
    this.byKey = new Map(all.map((d) => [d.key, d]));
    this.byFeedId = new Map(all.flatMap((d) => (d.feedIds ?? []).map((g) => [g, d] as const)));
  }
  feedIdOf(f: FeedItem) { return eventNumber(this.host, f.guid); }
}

export const keyOf = (item: DraftItem, title = firstText(item.title)) =>
  dedupeKey({ title, start: item.start ?? null, placeName: item.placeName ?? null, town: item.town });
