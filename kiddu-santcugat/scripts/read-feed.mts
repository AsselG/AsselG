// One reading of the official feed, as the site's own daily job does it. Started by scripts/morning-read.sh, in the folder of the version that is live.
// No AI. What it may publish is decided by that version's config. Prints counts only, never names or keys of families.
const at = (p: string) => `${process.cwd()}/${p}`;
const { runPipeline } = await import(at('pipeline/run.ts'));
const { listDrafts, listItems } = await import(at('lib/gathering.ts'));
const run = await runPipeline({ area: 'sant-cugat', ai: false, tidy: true, types: ['rss'] });
const count: Record<string, number> = {};
for (const d of await listDrafts()) count[d.status] = (count[d.status] ?? 0) + 1;
const read = run.sources.filter((s: { status: string }) => s.status !== 'disabled');
console.log(JSON.stringify({ at: run.startedAt, sources: read.map((s: Record<string, unknown>) => ({ id: s.id, status: s.status, listed: s.extracted, error: s.error })), new: run.totals.queued, published: run.totals.published, takenOff: run.totals.withdrawn ?? 0, drafts: count, public: (await listItems()).length }));
const ok = read.length > 0 && read.every((s: { status: string }) => s.status === 'ok' || s.status === 'unchanged');
console.log(ok ? 'OK: the feed was read' : 'FAILED: the feed was not read; nobody would notice a cancellation today');
process.exit(ok ? 0 : 1);
