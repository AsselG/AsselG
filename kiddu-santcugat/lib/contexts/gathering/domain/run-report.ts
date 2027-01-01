/** What one reading of the sources did, shown on the editor's dashboard. */
export interface SourceResult {
  id: string; name: string; url: string;
  status: 'ok' | 'unchanged' | 'blocked-robots' | 'blocklisted' | 'error' | 'invalid-output' | 'skipped-budget' | 'disabled' | 'needs-ai' | 'not-due';
  error?: string; extracted: number; queued: number; published: number; rejected: number;
}
export interface RunReport {
  runId: string; area: string; startedAt: string; finishedAt: string; budgetReached: boolean;
  aiCalls: Record<string, number> & { total: number };
  tokens: { input: number; output: number }; costEur: number;
  totals: { fetched: number; changed: number; extracted: number; published: number; queued: number; rejected: number; unchanged: number; skipped: number; escalated: number; invalid: number; freshnessChecked: number; withdrawn?: number };
  sources: SourceResult[];
}

export function newRun(area: string, startedAt: string, suffix: string): RunReport {
  return {
    runId: `${startedAt.replace(/[-:T]/g, '').slice(0, 12)}-${suffix}`, area, startedAt, finishedAt: startedAt, budgetReached: false,
    aiCalls: { total: 0 }, tokens: { input: 0, output: 0 }, costEur: 0,
    totals: { fetched: 0, changed: 0, extracted: 0, published: 0, queued: 0, rejected: 0, unchanged: 0, skipped: 0, escalated: 0, invalid: 0, freshnessChecked: 0, withdrawn: 0 },
    sources: [],
  };
}

export const newestFirst = (runs: RunReport[]) => runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.runId.localeCompare(a.runId));

/** How each source did the last time it was read. `runs`: newest first. */
export function latestBySource(runs: RunReport[]): (SourceResult & { at: string })[] {
  const latest = new Map<string, SourceResult & { at: string }>();
  for (const r of runs) for (const s of r.sources) if (!latest.has(s.id)) latest.set(s.id, { ...s, at: r.startedAt });
  return [...latest.values()];
}
export const failed = (s: SourceResult) => s.status === 'error' || s.status === 'invalid-output';
/** The run of this month in which the AI budget was used up, if there is one. */
export const budgetRun = (runs: RunReport[], now: string) => runs.find((r) => r.startedAt.slice(0, 7) === now.slice(0, 7) && r.budgetReached);

/** AI spend in the calendar month of `now` (euros). */
export function spentInMonth(runs: RunReport[], now: string): number {
  const month = now.slice(0, 7);
  return runs.filter((r) => r.startedAt.slice(0, 7) === month).reduce((sum, r) => sum + r.costEur, 0);
}
