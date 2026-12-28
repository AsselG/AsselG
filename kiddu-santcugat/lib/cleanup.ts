import 'server-only';
import { siteConfig } from './config';
import { store } from './store';
import { partyExists, purgePartyIfExpired } from './party';
import { planExists, purgePlanIfExpired } from './social';

const CURSOR = 'cleanup:next';
type Count = 'parties' | 'plans' | 'orphans' | 'counters';

/**
 * Keeps the promise on every event page: "deleted N days after the event".
 * Runs daily (netlify/functions/cleanup.mjs → POST /api/cleanup), so nothing depends on someone reopening the page.
 * A run stops after `budgetMs`, before Netlify would cut it off, remembers where it was (`stopped`), and the next
 * call goes on from there, so the end of the list is always reached.
 */
export async function purgeExpired(now: string, budgetMs = (siteConfig().cleanup?.seconds_per_run ?? 7) * 1000): Promise<Record<Count, number> & { stopped?: true }> {
  const kv = store();
  const until = Date.now() + budgetMs;
  const r = { parties: 0, plans: 0, orphans: 0, counters: 0 };
  const orphan = (prefix: string, exists: (id: string) => Promise<boolean>) => async (k: string) => {
    if (await exists(k.slice(prefix.length).split(':')[0])) return false;
    await kv.del(k);
    return true;
  };
  const steps: [prefix: string, count: Count, purge: (key: string) => Promise<boolean>][] = [
    ['party:', 'parties', (k) => purgePartyIfExpired(k.slice('party:'.length), now)],
    ['plan:', 'plans', (k) => purgePlanIfExpired(k.slice('plan:'.length), now)],
    // Answers, questions or a picture whose event is gone (a delete that stopped half-way).
    ...['partyans:', 'partyq:', 'partyimg:'].map((p): (typeof steps)[number] => [p, 'orphans', orphan(p, partyExists)]),
    ['rsvp:', 'orphans', orphan('rsvp:', planExists)],
    // Daily "new events" counters only matter for today.
    ['partynew:', 'counters', async (k) => { if (k.slice('partynew:'.length) >= now.slice(0, 10)) return false; await kv.del(k); return true; }],
  ];
  const from = await kv.get<string>(CURSOR); // the last key the previous run looked at
  const start = Math.max(0, steps.findIndex(([p]) => from?.startsWith(p)));
  for (const [i, [prefix, count, purge]] of steps.entries()) {
    if (i < start) continue;
    for (const k of (await kv.list(prefix)).sort()) {
      if (i === start && from && k <= from) continue;
      if (await purge(k)) r[count]++;
      if (Date.now() >= until) { await kv.set(CURSOR, k); return { ...r, stopped: true }; }
    }
  }
  if (from) await kv.del(CURSOR);
  return r;
}
