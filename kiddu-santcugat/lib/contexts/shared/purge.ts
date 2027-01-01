/** One kind of stored thing to look through. `purge` deletes what has expired and tells whether it did. */
export interface PurgeStep<C extends string> { prefix: string; count: C; purge: (key: string) => Promise<boolean> }
export interface PurgeStore {
  keys: (prefix: string) => Promise<string[]>;
  /** The last key an earlier run looked at, when it ran out of time. */
  cursor: { read: () => Promise<string | null>; save: (key: string) => Promise<void>; clear: () => Promise<void> };
}

/**
 * Goes through everything that may have expired. A run stops when time is up, remembers where it was (`stopped`), and the next
 * one goes on from there, so the end of the list is always reached. So the order of the steps has to stay the same.
 */
export async function purgeInTurns<C extends string>(steps: PurgeStep<C>[], { keys, cursor }: PurgeStore, timeIsUp: () => boolean): Promise<Record<C, number> & { stopped?: true }> {
  const done = Object.fromEntries(steps.map((s) => [s.count, 0])) as Record<C, number>;
  const from = await cursor.read();
  const first = Math.max(0, steps.findIndex((s) => from?.startsWith(s.prefix)));
  for (const [i, step] of steps.entries()) {
    if (i < first) continue;
    for (const k of (await keys(step.prefix)).sort()) {
      if (i === first && from && k <= from) continue;
      if (await step.purge(k)) done[step.count]++;
      if (timeIsUp()) { await cursor.save(k); return { ...done, stopped: true as const }; }
    }
  }
  if (from) await cursor.clear();
  return done;
}
