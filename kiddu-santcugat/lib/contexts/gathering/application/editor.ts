import type { Item } from '../../../types';
import { ChangedError, draftIdOfItem, itemIdOf, itemOf, markPublished, markRejected, markTakenOff, type Draft, type Origin } from '../domain/draft';
import type { DraftRepository, PublishedItems } from '../ports';

/**
 * The editor's three decisions. In all of them the draft (the decision) is written before the public item,
 * so a run at the same moment sees the decision first.
 */
export function editorDecisions({ drafts, items }: { drafts: DraftRepository; items: PublishedItems }) {
  return {
    /** `was`: the draft as the caller read it (JSON); if it changed since, nothing is published (ChangedError). */
    async publishDraft(d: Draft, origin: Origin, now: string, was?: string): Promise<Item> {
      const item = itemOf(d, origin, now); // first: without a location nothing may change
      markPublished(d, origin, now);
      if (was === undefined) await drafts.save(d);
      else if (!(await drafts.replace(d.id, d, was))) throw new ChangedError('changed meanwhile');
      await items.change([item]);
      return item;
    },
    /** An editor takes an item off the public site. */
    async unpublish(itemId: string, now: string): Promise<void> {
      const d = await drafts.get(draftIdOfItem(itemId));
      if (d) { markTakenOff(d, now); await drafts.save(d); }
      await items.change([], [itemId]);
    },
    async rejectDraft(d: Draft, reason: string, now: string): Promise<void> {
      markRejected(d, reason, now);
      await drafts.save(d);
      await items.change([], [itemIdOf(d.id)]);
    },
  };
}
export type EditorDecisions = ReturnType<typeof editorDecisions>;
