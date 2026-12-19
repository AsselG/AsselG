import 'server-only';
import { store } from './store';
import { partyExists, purgePartyIfExpired } from './party';
import { planExists, purgePlanIfExpired } from './social';

/**
 * Keeps the promise on every event page: "deleted N days after the event".
 * Runs daily (netlify/functions/cleanup.mjs → POST /api/cleanup), so nothing depends on someone reopening the page.
 */
export async function purgeExpired(now: string) {
  const kv = store();
  const r = { parties: 0, plans: 0, orphans: 0, counters: 0 };
  for (const k of await kv.list('party:')) if (await purgePartyIfExpired(k.slice('party:'.length), now)) r.parties++;
  for (const k of await kv.list('plan:')) if (await purgePlanIfExpired(k.slice('plan:'.length), now)) r.plans++;
  // Answers, questions or a picture whose event is gone (a delete that stopped half-way).
  for (const prefix of ['partyans:', 'partyq:', 'partyimg:']) {
    for (const k of await kv.list(prefix)) {
      const id = k.slice(prefix.length).split(':')[0];
      if (!(await partyExists(id))) { await kv.del(k); r.orphans++; }
    }
  }
  for (const k of await kv.list('rsvp:')) {
    if (!(await planExists(k.slice('rsvp:'.length).split(':')[0]))) { await kv.del(k); r.orphans++; }
  }
  // Daily "new events" counters only matter for today.
  const today = now.slice(0, 10);
  for (const k of await kv.list('partynew:')) if (k.slice('partynew:'.length) < today) { await kv.del(k); r.counters++; }
  return r;
}
