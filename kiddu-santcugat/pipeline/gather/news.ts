import type { Draft } from '../../lib/contexts/gathering/domain/draft';
import { cancelledFacts } from '../feeds';

/** Left the category and the title words of its feed: for an editor's decision that is news, coming back is not. */
export const OUT = '|out';

/** Does this page say something else than when an editor decided? When not, what it says now becomes what was decided on. */
export function isNews(d: Draft, url: string, facts: string): boolean {
  if (!d.decided) return true;
  if (![facts, cancelledFacts(facts), facts + OUT].includes(d.decided[url])) return true;
  d.decided[url] = facts; // "cancelled" taken back: said again, it is news
  return false;
}
/** Every page that lists it says again what it said when the editor decided. */
export const backAgain = (d: Draft) => d.sources.every((x) => !x.facts || d.decided?.[x.url] === x.facts);
