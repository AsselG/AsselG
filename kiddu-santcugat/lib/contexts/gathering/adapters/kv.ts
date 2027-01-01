import { createHash } from 'node:crypto';
import type { KV } from '../../../store';
import type { Item } from '../../../types';
import type { Draft } from '../domain/draft';
import { newestFirst, type RunReport } from '../domain/run-report';
import type { GatheringStore, PageCache } from '../ports';

const draftKey = (id: string) => `draft:${id}`;
const runKey = (id: string) => `run:${id}`;
const pageKey = (url: string) => `page:${createHash('sha1').update(url).digest('hex')}`;
/** Everything published, in one document: the home page reads it on every visit, so it must not cost one read per event. */
const ITEMS = 'catalogue:items';
type Items = Record<string, Item>;

/** The gathering's data as documents in the key-value store. `kv` is asked each time: the store is chosen on first use. */
export function kvGatheringStore(kv: () => KV): GatheringStore {
  const all = async <T>(prefix: string) => (await Promise.all((await kv().list(prefix)).map((k) => kv().get<T>(k)))).filter((x) => !!x) as T[];
  const getDraft = (id: string) => kv().get<Draft>(draftKey(id));
  return {
    drafts: {
      get: getDraft,
      save: (d) => kv().set(draftKey(d.id), d),
      list: async (status) => (await all<Draft>('draft:')).filter((d) => !status || d.status === status),
      async replace(id, next, was) {
        const same = (cur: Draft | null) => (cur ? JSON.stringify(cur) : undefined) === was;
        if (next) return !!(await kv().update<Draft>(draftKey(id), (cur) => (same(cur) ? next : null)));
        if (!same(await getDraft(id))) return false;
        await kv().del(draftKey(id));
        return true;
      },
    },
    items: {
      list: async () => Object.values((await kv().get<Items>(ITEMS)) ?? {}),
      async change(put, remove = [], was) {
        if (!put.length && !remove.length) return;
        await kv().update<Items>(ITEMS, (cur) => {
          const next = { ...cur };
          const untouched = (id: string) => !was || (next[id] ? JSON.stringify(next[id]) : undefined) === was.get(id);
          for (const id of remove) if (untouched(id)) delete next[id];
          for (const i of put) if (untouched(i.id)) next[i.id] = i;
          return next;
        });
      },
    },
    runs: {
      save: (r) => kv().set(runKey(r.runId), r),
      list: async () => newestFirst(await all<RunReport>('run:')),
    },
    pages: {
      get: (url) => kv().get<PageCache>(pageKey(url)),
      save: (p) => kv().set(pageKey(p.url), p),
    },
  };
}
