import { parseMenu, validDate, validTime, type Party } from './party-logic';
import { cleanName, cleanText } from './social-logic';

type Get = (k: string) => string;
export type PartyDetails = Omit<Party, 'id' | 'guests' | 'createdAt' | 'hostKeyHash' | 'updates' | 'changes'>;
export type DetailField = 'honoree' | 'date' | 'time' | 'end' | 'venue' | 'menu';

/** Party details from a form, or the fields that are missing or wrong. `menuRequired` for the editor form. */
export function readDetails(get: Get, menuRequired = false): { ok: true; value: PartyDetails } | { ok: false; missing: DetailField[] } {
  const honoree = cleanName(get('honoree'));
  const date = get('date'), time = get('time'), end = get('end');
  const venue = cleanText(get('venue'), 60);
  const menu = parseMenu(get('menu'));
  const ageN = Number(get('age'));
  const rsvpBy = get('rsvpBy');
  const missing: DetailField[] = [];
  if (!honoree) missing.push('honoree');
  if (!validDate(date)) missing.push('date');
  if (!validTime(time)) missing.push('time');
  if (end && !validTime(end)) missing.push('end');
  if (!venue) missing.push('venue');
  if (menuRequired && menu.length === 0) missing.push('menu');
  if (missing.length) return { ok: false, missing };
  return {
    ok: true,
    value: {
      kind: 'birthday', honoree: honoree!, age: Number.isInteger(ageN) && ageN >= 1 && ageN <= 18 ? ageN : undefined,
      hostName: cleanText(get('hostName'), 40) || undefined, start: `${date}T${time}`, end: end || undefined,
      venue, address: cleanText(get('address'), 120) || undefined,
      message: get('message').replace(/\r/g, '').trim().slice(0, 400) || undefined,
      rsvpBy: validDate(rsvpBy) ? rsvpBy : undefined, menu,
    },
  };
}

/** "Pau\nMartina, Leo" → first names, cleaned. */
export const readChildren = (raw: string) => raw.split(/\n|,/).map((s) => cleanName(s)).filter((s): s is string => !!s);
