/**
 * The gathering context, connected to the real store and the known venues. Pages, routes and scripts use it from here.
 * scripts/morning-read.sh imports this file by its path from the version that is live, so the path and the names are a contract.
 * The rules are in lib/contexts/gathering (see lib/contexts/README.md).
 */
import { kvGatheringStore } from './contexts/gathering/adapters/kv';
import { editorDecisions } from './contexts/gathering/application/editor';
import { reviewDraft as reviewDraftWith } from './contexts/gathering/application/review-draft';
import { differences as differencesAt } from './contexts/gathering/domain/differences';
import type { Draft } from './contexts/gathering/domain/draft';
import { spentInMonth } from './contexts/gathering/domain/run-report';
import { areaConfig, siteConfig } from './config';
import { loadPlaces } from './places';
import { store } from './store';
import type { Theme } from './types';

export {
  ChangedError, decide, dedupeKey, draftIdOf, firstText, itemIdOf, itemOf, lastDay, newParts, PublishError, seenOf,
  type Draft, type DraftItem, type Evidence, type Says, type SourceRef,
} from './contexts/gathering/domain/draft';
export { nowSays, takeTheirs, type Difference } from './contexts/gathering/domain/differences';
export { ASK, CHANGED, SECOND } from './contexts/gathering/domain/questions';
export { budgetRun, failed, latestBySource, type RunReport, type SourceResult } from './contexts/gathering/domain/run-report';
export { SAME_POINT_KM } from './contexts/gathering/domain/venues';
export type { PageCache } from './contexts/gathering/ports';

export const gatheringStore = kvGatheringStore(store);
const { drafts, items, runs, pages } = gatheringStore;

export const getDraft = drafts.get;
export const saveDraft = drafts.save;
export const listDrafts = drafts.list;
export const replaceDraft = drafts.replace;
export const listItems = items.list;
export const changeItems = items.change;
export const deleteItem = (id: string) => items.change([], [id]);
export const listRuns = runs.list;
export const getPageCache = pages.get;
export const savePageCache = pages.save;

/** AI spend in the calendar month of `now` (euros). */
export const monthSpend = async (now: string) => spentInMonth(await runs.list(), now);
/** Where the draft and its sources say something else now. */
export const differences = (d: Draft) => differencesAt(d, loadPlaces());
const decisions = editorDecisions(gatheringStore);
export const { publishDraft, unpublish, rejectDraft } = decisions;
/** The review page's buttons. */
export const reviewDraft = reviewDraftWith({
  drafts, decisions, setting: () => ({ places: loadPlaces(), themes: siteConfig().themes as Theme[], areaName: areaConfig().name }),
});
