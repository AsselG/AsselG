/** A party for people and their apps: its title, its calendar file and its place on a map. */
import type { Party } from './contexts/party/domain/party';
import { t } from './i18n';
import { isClock } from './time';
import type { Lang } from './types';

/** "Laia is turning 7!" or "Laia's birthday party". */
export const partyTitle = (p: Party, lang: Lang) =>
  p.age ? t(lang, 'partyTurning', { name: p.honoree, age: p.age }) : t(lang, 'partyOf', { name: p.honoree });

/** Google Maps search link for the venue (no coordinates needed). */
export const mapLink = (p: Party) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.venue, p.address].filter(Boolean).join(', '))}`;

const pad = (n: number) => String(n).padStart(2, '0');
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Calendar file. Without an end time the calendar entry lasts 2 hours. */
export function partyIcs(p: Party, url: string, title: string, nowIso: string): string {
  const [d, t] = p.start.split('T');
  const startLocal = `${d.replace(/-/g, '')}T${t.replace(':', '')}00`;
  let endLocal: string;
  if (p.end && isClock(p.end) && p.end > t) endLocal = `${d.replace(/-/g, '')}T${p.end.replace(':', '')}00`;
  else {
    const [h, m] = t.split(':').map(Number);
    const total = Math.min(h * 60 + m + 120, 23 * 60 + 59);
    endLocal = `${d.replace(/-/g, '')}T${pad(Math.floor(total / 60))}${pad(total % 60)}00`;
  }
  const stamp = nowIso.replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const location = [p.venue, p.address].filter(Boolean).join(', ');
  const news = (p.updates ?? []).slice(0, 5).map((u) => u.text);
  const description = [...news, url].join('\n\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kiddu//Party//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(title)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Madrid',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT', `UID:party-${p.id}@kiddu`, `DTSTAMP:${stamp}`, `SEQUENCE:${(p.changes ?? []).length}`,
    `DTSTART;TZID=Europe/Madrid:${startLocal}`, `DTEND;TZID=Europe/Madrid:${endLocal}`,
    `SUMMARY:${icsText(title)}`, `LOCATION:${icsText(location)}`, `DESCRIPTION:${icsText(description)}`, `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
