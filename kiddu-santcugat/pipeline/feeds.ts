import { createHash } from 'node:crypto';
import { decodeEntities, htmlToText } from './html';
import { matchPlace, norm, type Place } from '../lib/places';
import { ASK, type DraftItem } from '../lib/gathering';
import type { Theme } from '../lib/types';
import type { Verified } from './verify';

/** One <item> of an RSS agenda feed in the format santcugat.cat publishes (extra fields: datainici, datafi, hora, lloc, x, y, tipus). */
export interface FeedItem { guid: string; title: string; link: string; description: string; tipus: string; datainici: string; datafi: string; hora: string; lloc: string; x: string; y: string }

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  if (!m) return '';
  return decodeEntities(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
};

export function parseRss(xml: string): FeedItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map(([, b]) => ({
    guid: tag(b, 'guid'), title: htmlToText(tag(b, 'title'), 300).replace(/\n/g, ' '), link: tag(b, 'link'),
    description: htmlToText(tag(b, 'description'), 4000).replace(/\n/g, ' '),
    tipus: tag(b, 'tipus'), datainici: tag(b, 'datainici'), datafi: tag(b, 'datafi'), hora: tag(b, 'hora'), lloc: tag(b, 'lloc').replace(/\s+/g, ' '), x: tag(b, 'x'), y: tag(b, 'y'),
  }));
}

const isoDate = (d: string) => { const m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const times = (h: string) => [...h.matchAll(/\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/g)].map((m) => `${m[1].padStart(2, '0')}:${m[2]}`);
/** A point somewhere in Catalonia; anything else is a mistake. */
export const nearHere = (lat: number | null, lng: number | null) => lat != null && lng != null && lat >= 40 && lat <= 43 && lng >= 0 && lng <= 4;
const coord = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() && Number.isFinite(n) ? n : null; };

/** Ages stated for the children taking part. "Menors de 12 anys han de venir acompanyats" is about supervision, so it is ignored. */
export function agesFrom(text: string): { min: number | null; max: number | null } {
  const range = text.match(/\bde\s+(\d{1,2})\s+a\s+(\d{1,2})\s+anys\b/i) ?? text.match(/\b(\d{1,2})\s*[-–]\s*(\d{1,2})\s*anys\b/i);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const from = text.match(/\bEdat(?: recomanada)?\s*:\s*\+?\s*(\d{1,2})\b/i) ?? text.match(/\ba partir de\s+(\d{1,2})\s+anys\b/i) ?? text.match(/\+\s?(\d{1,2})\s+anys\b/i);
  return { min: from ? Number(from[1]) : null, max: null };
}
export function priceFrom(text: string): number | null {
  // "Preu: 7€ (…). Gratuït per a menors de 3 anys" costs 7 euros: a stated price wins over the word "free".
  const m = text.match(/\bpreu\b[^€.\d]{0,30}(\d{1,3}(?:[.,]\d{1,2})?)\s*€/i);
  if (m) return Number(m[1].replace(',', '.'));
  if (/€|\beuros?\b/i.test(text)) return null; // an amount we cannot place: unknown, not a guess
  return /\bgratu[iï]t/i.test(text) || /\bentrada lliure\b/i.test(text) ? 0 : null;
}
const THEME_WORDS: [Theme, RegExp][] = [
  ['fun', /\b(cavalcada|patge|patgessa|reis|inflables|jocs|festa)\b/i],
  ['sport', /\b(cursa|esport|futbol|bàsquet|natació|patinatge|race|hoquei)/i],
  ['nature', /\b(natura|bosc|hort|parc natural|collserola|animals|excursió)/i],
  ['education', /\b(conte|contes|llegim|lectura|biblioteca|ciència|taller de robòtica|museu)/i],
  ['art', /\b(titelles|teatre|màgia|música|concert|dansa|dibuix|pintura|arts?\b|circ\b|cinema|festival anima|pel·lícul|òpera|espectacle)/i],
];
export function themesFrom(text: string): Theme[] {
  const t = THEME_WORDS.filter(([, re]) => re.test(text)).map(([th]) => th).slice(0, 2);
  return t.length ? t : ['fun'];
}
/** A film about animals is not a nature activity: when the title says what it is, the description is not asked. */
const themesOf = (title: string, description: string) => (THEME_WORDS.some(([, re]) => re.test(title)) ? themesFrom(title) : themesFrom(description));

/** The venue's name starts with a square, street or park (an address in brackets does not count), or it is a parade or a walk. */
const OUTDOOR = /^(placa|pl|parc|jardins|carrer|c|avinguda|av|rambla|platja|bosc|camp|passeig|pg)\b/;
const OUTDOOR_TITLE = /\b(cavalcada|ruta|rutes|passejada|excursio|trenet)\b/;

/** "Cancelled" or "postponed" in Catalan and Spanish, on text without accents or signs: "CANCEL·LAT" is "cancel lat". Not "suspens" (a thriller). */
const CANCELLED = /\b(?:s |es )?(?:cancel l|cancell?a|anul l|anull?a|ajorna|aplaza|pospos|pospon|pospues|suspes|suspen\b|suspend|desconvoc|cancell?ed\b|no es (?:fara|celebrara)\b|no se (?:hara|celebrara)\b|no es dura a terme|no se (?:realizara|llevara a cabo)|no tindra lloc|no tendra lugar|sense efecte\b|sin efecto\b)\w*/g;
/**
 * Changes announced inside the text, for events that published themselves (once an editor has decided, any change counts).
 * "Avís" with its accent, or followed by a sign: "avis" are grandparents. "Atenció" only as a heading.
 */
const NOTICE = /\bes trasllada|\btraslladat|\bse traslada|\btrasladad[oa]\b|\bpassa a (?:les|fer|ser|el dia)\b|\bno es fa\b|\bno es podra fer\b|\bnou (?:horari|lloc|espai|dia)\b|\bnova (?:data|hora|ubicacio|localitzacio|adreca)\b|\bnuev[oa] (?:horario|hora|fecha|lugar|ubicacion)\b|\bcanvi (?:de |d )(?:data|dia|hora|horari|lloc|espai|ubicacio)\b|\bcambio de (?:fecha|dia|hora|horario|lugar)\b/;
const HEADING = /(?<!\p{L})(?:avís|aviso)(?!\p{L})|(?<!\p{L})(?:avis|atenci[oó]n?)\s*[:!(]/iu;
/** NFKC: the old single letter "\u0140" counts as "l·". */
const plain = (text: string) => norm(text.normalize('NFKC'));
export const MENTIONED = `${ASK}the text mentions a cancellation or a change`;
export const WORDS = `${ASK}it no longer passes the filter of this feed (category and words in the title); is it still for families?`;
export const isCancelled = (title: string) => plain(title).search(CANCELLED) >= 0;
/** The title an event had before it was cancelled, to find it again when the feed gives no number. */
export const withoutCancelled = (title: string) => plain(title).replace(CANCELLED, ' ');
/**
 * Everything the feed says about an event, as a fingerprint: after an editor's decision any change is shown to the editor again
 * (Assel, 28 Dec 2026). Not counted: spaces, "cancelled" in the title (cancelledFacts), and less than about 100 metres on the map.
 */
export const factsOf = (f: FeedItem) => createHash('sha1').update(JSON.stringify([
  withoutCancelled(f.title).replace(/\s+/g, ' ').trim(), ...[f.datainici, f.datafi, f.hora, f.lloc, f.description].map((x) => x.replace(/\s+/g, ' ').trim()),
  coord(f.x)?.toFixed(3), coord(f.y)?.toFixed(3),
])).digest('hex').slice(0, 16);
/** The same, said by a title with "cancelled" in it. */
export const cancelledFacts = (facts: string) => `cancelled|${facts}`;
/** The feed's own number for an event, with the address of its site; with or without "www." it is the same site. */
export const eventNumber = (host: string, guid: string) => (guid ? `${host.replace(/^www\./, '')}#${guid}` : undefined);
/** The feed no longer lists it. */
export const GONE = 'gone';
/** An event of one day lasts until it starts (then a feed may simply drop it), without a time until its day is over; one of several days until its end. */
export const untilOf = (i: { start?: string; end?: string }) => (i.end && i.end.slice(0, 10) > (i.start ?? '').slice(0, 10) ? i.end : (i.start ?? '').replace('T00:00', 'T23:59'));

/** Day (with the last day, if there is one) and time as the feed writes them. */
export const whenText = (f: FeedItem) => `${f.datainici}${f.datafi && f.datafi !== f.datainici ? ` - ${f.datafi}` : ''} ${f.hora}`.trim();
/** Builds a draft from a structured feed item. Facts come from the feed; the town hall's own text is not copied. */
export function feedToDraft(f: FeedItem, ctx: { now: string; places: Place[]; defaultTown: string; keepPast?: boolean }): Verified {
  const issues: string[] = [];
  let confidence = 1;
  const title = f.title.replace(/\s+/g, ' ').trim();
  const day = isoDate(f.datainici);
  if (!title || !day) return { item: null as never, evidence: { title: null, date: null, price: null, age: null, place: null }, issues: ['Title or date missing'], confidence: 0, rejectReason: 'bad item' };
  if (isCancelled(title)) return { item: null as never, evidence: { title, date: null, price: null, age: null, place: null }, issues: ['Cancelled or postponed'], confidence: 0, rejectReason: 'cancelled' };
  const [t1, t2] = times(f.hora);
  if (!t1) { issues.push('Time missing'); confidence -= 0.1; }
  const start = `${day}T${t1 ?? '00:00'}`;
  const endDay = isoDate(f.datafi) ?? day;
  if (!ctx.keepPast && endDay < ctx.now.slice(0, 10)) return { item: null as never, evidence: { title, date: null, price: null, age: null, place: null }, issues: ['Already happened'], confidence: 0, rejectReason: 'past event' };
  const end = t2 ? `${endDay}T${t2}` : endDay !== day ? `${endDay}T23:59` : undefined;
  let lat = coord(f.y), lng = coord(f.x);
  if (!nearHere(lat, lng)) { lat = null; lng = null; }
  const place = matchPlace(ctx.places, f.lloc);
  if (lat == null && place) { lat = place.lat; lng = place.lng; }
  if (lat == null) { issues.push('Location unknown: choose a place for the map'); confidence -= 0.25; }
  const words = plain(`${f.lloc} ${f.description}`), notice = words.search(CANCELLED) >= 0 || NOTICE.test(words) || HEADING.test(`${f.lloc} ${f.description}`);
  if (notice) { issues.push(MENTIONED); confidence -= 0.25; }
  const ages = agesFrom(f.description);
  const item: DraftItem = {
    id: '', type: 'event', status: 'draft', title: { ca: title }, originalLanguage: 'ca', descriptionAiGenerated: false,
    themes: themesOf(title, f.description), ageMin: ages.min, ageMax: ages.max, price: priceFrom(f.description),
    indoor: !OUTDOOR.test(norm(f.lloc)) && !OUTDOOR_TITLE.test(norm(title)), lat, lng,
    placeName: f.lloc || undefined, address: place?.address, town: ctx.defaultTown,
    start, end, sourceUrl: /^https?:\/\//.test(f.link) ? f.link : '', lastChecked: ctx.now.slice(0, 10),
  };
  return { item, evidence: { title, date: whenText(f), price: null, age: null, place: f.lloc || null }, issues, confidence: Math.max(0, Math.round(confidence * 100) / 100) };
}
