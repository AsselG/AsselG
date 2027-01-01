import 'server-only';
import { siteConfig } from './config';
import { COMMUNITY_KEYS } from './contexts/community/adapters/kv';
import { PARTY_KEYS } from './contexts/party/adapters/kv';
import { purgeInTurns, type PurgeStep } from './contexts/shared/purge';
import { partyExists, purgePartyIfExpired } from './party';
import { planExists, purgePlanIfExpired } from './social';
import { store } from './store';

const CURSOR = 'cleanup:next';
type Count = 'parties' | 'plans' | 'orphans' | 'counters';

/**
 * Keeps the promise on every event page: "deleted N days after the event".
 * Runs daily (netlify/functions/cleanup.mjs → POST /api/cleanup), so nothing depends on someone reopening the page.
 * A run stops after `budgetMs`, before Netlify would cut it off, and the next call goes on from there.
 */
export function purgeExpired(now: string, budgetMs = (siteConfig().cleanup?.seconds_per_run ?? 7) * 1000) {
  const kv = store(), until = Date.now() + budgetMs;
  const step = (prefix: string, count: Count, purge: (rest: string) => Promise<boolean>): PurgeStep<Count> => ({ prefix, count, purge: (k) => purge(k.slice(prefix.length)) });
  const dropIf = (prefix: string, count: Count, old: (rest: string) => boolean | Promise<boolean>) => step(prefix, count, async (rest) => { const drop = await old(rest); if (drop) await kv.del(prefix + rest); return drop; });
  /** Answers, questions or a picture whose event is gone (a delete that stopped half-way). */
  const orphans = (prefix: string, exists: (id: string) => Promise<boolean>) => dropIf(prefix, 'orphans', async (rest) => !(await exists(rest.split(':')[0])));
  return purgeInTurns<Count>([
    step(PARTY_KEYS.party, 'parties', (id) => purgePartyIfExpired(id, now)),
    step(COMMUNITY_KEYS.plan, 'plans', (id) => purgePlanIfExpired(id, now)),
    ...[PARTY_KEYS.answer, PARTY_KEYS.question, PARTY_KEYS.picture].map((p) => orphans(p, partyExists)),
    orphans(COMMUNITY_KEYS.planAnswer, planExists),
    dropIf(PARTY_KEYS.newOnDay, 'counters', (day) => day < now.slice(0, 10)), // only matters for today
  ], {
    keys: (prefix) => kv.list(prefix),
    cursor: { read: () => kv.get<string>(CURSOR), save: (k) => kv.set(CURSOR, k), clear: () => kv.del(CURSOR) },
  }, () => Date.now() >= until);
}
