import { isClock } from '../../../time';
import { cleanName, cleanParagraphs, cleanText } from '../../shared/input';
import type { PartyDetails } from './party';

/** What the host's form may contain. */
export type DetailField = 'honoree' | 'date' | 'time' | 'end' | 'venue' | 'menu';

export const validDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** "Pizza, Hot dog\nSandwich" → ["Pizza", "Hot dog", "Sandwich"] (trimmed, unique, at most 12). */
export function parseMenu(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/[\n,;]/)) {
    const s = cleanText(part, 40);
    if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
  }
  return out.slice(0, 12);
}

/** Party details from a form, or the fields that are missing or wrong. `menuRequired` for the editor form. */
export function readDetails(get: (k: string) => string, menuRequired = false): { ok: true; value: PartyDetails } | { ok: false; missing: DetailField[] } {
  const honoree = cleanName(get('honoree'));
  const date = get('date'), time = get('time'), end = get('end');
  const venue = cleanText(get('venue'), 60);
  const menu = parseMenu(get('menu'));
  const age = Number(get('age'));
  const rsvpBy = get('rsvpBy');
  const missing: DetailField[] = [];
  if (!honoree) missing.push('honoree');
  if (!validDate(date)) missing.push('date');
  if (!isClock(time)) missing.push('time');
  if (end && !isClock(end)) missing.push('end');
  if (!venue) missing.push('venue');
  if (menuRequired && menu.length === 0) missing.push('menu');
  if (missing.length) return { ok: false, missing };
  return {
    ok: true,
    value: {
      kind: 'birthday', honoree: honoree!, age: Number.isInteger(age) && age >= 1 && age <= 18 ? age : undefined,
      hostName: cleanText(get('hostName'), 40) || undefined, start: `${date}T${time}`, end: end || undefined,
      venue, address: cleanText(get('address'), 120) || undefined,
      message: cleanParagraphs(get('message'), 400) || undefined,
      rsvpBy: validDate(rsvpBy) ? rsvpBy : undefined, menu,
    },
  };
}

/** "Pau\nMartina, Leo" → first names, cleaned. */
export const readChildren = (raw: string) => raw.split(/\n|,/).map((s) => cleanName(s)).filter((s): s is string => !!s);
