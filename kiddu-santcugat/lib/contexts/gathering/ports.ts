import type { Item } from '../../types';
import type { Draft } from './domain/draft';
import type { RunReport } from './domain/run-report';

/** What the gathering of events needs from a store. Today: adapters/kv.ts. */
export interface DraftRepository {
  get(id: string): Promise<Draft | null>;
  save(d: Draft): Promise<void>;
  list(status?: Draft['status']): Promise<Draft[]>;
  /** Writes (or with null deletes) a draft only if it is still what the caller read (`was`, JSON). false: someone changed it meanwhile. */
  replace(id: string, next: Draft | null, was: string | undefined): Promise<boolean>;
}
/** What families see. */
export interface PublishedItems {
  list(): Promise<Item[]>;
  /** `was`: the items as the caller read them (JSON). What someone else changed since then is left alone. */
  change(put: Item[], remove?: string[], was?: Map<string, string>): Promise<void>;
}
export interface RunRepository {
  save(r: RunReport): Promise<void>;
  /** Newest first. */
  list(): Promise<RunReport[]>;
}
/** The fingerprint of a page when it was last read. */
export interface PageCache { url: string; hash: string; fetchedAt: string }
export interface PageMemory {
  get(url: string): Promise<PageCache | null>;
  save(p: PageCache): Promise<void>;
}
export interface GatheringStore { drafts: DraftRepository; items: PublishedItems; runs: RunRepository; pages: PageMemory }
