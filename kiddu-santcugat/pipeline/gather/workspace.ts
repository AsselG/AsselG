import { draftIdOfItem, itemIdOf, type Draft } from '../../lib/contexts/gathering/domain/draft';
import type { DraftRepository, PublishedItems } from '../../lib/contexts/gathering/ports';
import type { Item } from '../../lib/types';

/**
 * What the store holds, read once (a unit of work). Changes are kept here and written together by save().
 * An editor may press a button meanwhile: whatever changed since it was read is left alone, and the editor's version is taken over.
 */
export class Workspace {
  private readonly draftWas: Map<string, string>;
  private readonly itemWas: Map<string, string>;
  private readonly changedDrafts = new Set<string>();
  private readonly put = new Map<string, Item>();
  private readonly remove = new Set<string>();

  private constructor(
    private readonly store: { drafts: DraftRepository; items: PublishedItems },
    readonly items: Map<string, Item>,
    readonly drafts: Map<string, Draft>,
  ) {
    this.draftWas = new Map([...drafts].map(([id, d]) => [id, JSON.stringify(d)]));
    this.itemWas = new Map([...items].map(([id, i]) => [id, JSON.stringify(i)]));
  }
  /** Items first: publishing writes the draft before the item, so an item seen here has its decision in the drafts read after it. */
  static async open(store: { drafts: DraftRepository; items: PublishedItems }) {
    const items = new Map((await store.items.list()).map((i) => [i.id, i]));
    const drafts = new Map((await store.drafts.list()).map((d) => [d.id, d]));
    return new Workspace(store, items, drafts);
  }

  keepDraft(d: Draft) { this.drafts.set(d.id, d); this.changedDrafts.add(d.id); }
  forgetDraft(id: string) { this.drafts.delete(id); this.changedDrafts.add(id); }
  keepItem(i: Item) { this.items.set(i.id, i); this.put.set(i.id, i); this.remove.delete(i.id); }
  dropItem(id: string) { if (this.items.delete(id)) this.remove.add(id); this.put.delete(id); }

  /** The drafts are written before the items, like everywhere else. */
  async save() {
    const ids = [...this.changedDrafts], lost = new Set<string>();
    for (let n = 0; n < ids.length; n += 20) {
      await Promise.all(ids.slice(n, n + 20).map(async (id) => { if (!(await this.saveDraft(id))) lost.add(itemIdOf(id)); }));
    }
    const mine = [...this.put.values()].filter((i) => !lost.has(i.id)), gone = [...this.remove].filter((id) => !lost.has(id));
    const fresh = mine.filter((i) => !this.itemWas.has(i.id));
    if (mine.length || gone.length || lost.size) { await this.store.items.change(mine, gone, this.itemWas); await this.reloadItems(); }
    await Promise.all(fresh.map((i) => this.takeBackIfRefused(i)));
    this.put.clear(); this.remove.clear(); this.changedDrafts.clear();
  }

  /** false: an editor was faster, and what they decided is now in `drafts`. */
  private async saveDraft(id: string): Promise<boolean> {
    const next = this.drafts.get(id) ?? null;
    const won = await this.store.drafts.replace(id, next, this.draftWas.get(id));
    const current = won ? next : await this.store.drafts.get(id);
    if (current) { if (!won) this.drafts.set(id, current); this.draftWas.set(id, JSON.stringify(current)); }
    else { if (!won) this.drafts.delete(id); this.draftWas.delete(id); }
    return won;
  }
  private async reloadItems() {
    this.items.clear(); this.itemWas.clear();
    for (const i of await this.store.items.list()) { this.items.set(i.id, i); this.itemWas.set(i.id, JSON.stringify(i)); }
  }
  /** Rejected in the moment between writing the draft and writing the item. */
  private async takeBackIfRefused(i: Item) {
    const d = await this.store.drafts.get(draftIdOfItem(i.id));
    if (!d || d.status === 'published') return;
    await this.store.items.change([], [i.id]);
    this.items.delete(i.id); this.itemWas.delete(i.id);
  }
}
