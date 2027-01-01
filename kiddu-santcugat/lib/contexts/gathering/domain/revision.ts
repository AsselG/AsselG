import { distanceKm } from '../../../geo';
import type { Theme } from '../../../types';
import { cleanText, pickAllowed } from '../../shared/input';
import { takeTheirs, type Difference } from './differences';
import { firstText, type Draft, type Says } from './draft';
import { nearHere, placeAt, SAME_POINT_KM, type Place } from './venues';

/** The review form as the editor sent it: every field is text, '' when missing. */
export interface RevisionForm { get(name: string): string; all(name: string): string[] }
export interface RevisionContext {
  /** Where the draft and its sources differ, as the editor saw it. */
  differences: Difference[];
  places: Place[]; themes: Theme[]; areaName: string;
  publishing: boolean;
}
/**
 * Why nothing was changed.
 * choose: a difference with the source was not answered · both: answered and also typed something else · place: a listed place and a typed one ·
 * long: text too long · value: something we cannot use · point: name, address and point may not belong together · end: one day moved, the other not ·
 * date: no start, or an end before it
 */
export type Refusal = 'choose' | 'both' | 'place' | 'long' | 'value' | 'point' | 'end' | 'date';

/** The longest text an editor can type. What came from a source may be longer and stays whole when it is not touched. */
const MAX = { title: 120, summary: 300, placeName: 80, address: 120, town: 60, bookingUrl: 300 };
type TextField = keyof typeof MAX;
const line = (v: unknown) => cleanText(v, 5000);
const number = (v: string, min: number, max: number) => { if (v.trim() === '') return null; const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const moment = (v: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? v : undefined);
const age = (v: string) => number(v, 0, 99), price = (v: string) => number(v, 0, 500);
const lat = (v: string) => number(v, -90, 90), lng = (v: string) => number(v, -180, 180);
const isLink = (v: string) => /^https?:\/\//.test(v);
const dayOf = (v: string | undefined) => (v ?? '').slice(0, 10);

/**
 * Applies what the editor typed and chose to the draft. Families go where this says, so what is unclear or unusable is refused, never dropped.
 * After a refusal the draft may be half changed: do not save it.
 */
export function revise(d: Draft, form: RevisionForm, ctx: RevisionContext): Refusal | null {
  // Where the source and the draft say something else, the editor must say which one is right.
  const choices = ctx.differences.map((x) => ({ key: x.key, theirs: x.theirs, pick: form.get(`use-${x.key}`) }));
  if (choices.some((x) => x.pick !== 'mine' && !(/^\d$/.test(x.pick) && x.theirs[Number(x.pick)]))) return 'choose';
  const taken = choices.filter((x) => x.pick !== 'mine').map((x) => ({ key: x.key, says: x.theirs[Number(x.pick)].says }));

  const typed = whatWasTyped(d, form, ctx.places);
  const refused = check(d, form, typed, taken);
  if (refused) return refused;
  apply(d, form, typed, taken, ctx);
  const i = d.item;
  if (i.type === 'event' && ((ctx.publishing && !i.start) || (i.start && i.end && i.end < i.start))) return 'date';
  return null;
}

/** What did the editor change? The old value is read the same way as the new one, so that a long name is not "changed". */
function whatWasTyped({ item }: Draft, form: RevisionForm, places: Place[]) {
  const touched = (name: string, old: unknown, read: (v: string) => unknown) => (read(form.get(name)) || null) !== (read(String(old ?? '')) || null);
  const amount = (read: (v: string) => number | null) => (v: string) => read(v)?.toString();
  const old: Record<TextField, string | undefined> = { title: firstText(item.title), summary: firstText(item.description), placeName: item.placeName, address: item.address, town: item.town, bookingUrl: item.bookingUrl };
  const text = (k: TextField) => touched(k, old[k], line);
  const place = {
    fromList: form.get('knownPlace') !== (placeAt(places, item)?.id ?? ''), name: text('placeName'), address: text('address'),
    point: touched('lat', item.lat, amount(lat)) || touched('lng', item.lng, amount(lng)), town: text('town'),
  };
  const groups: Record<string, boolean> = {
    title: text('title'),
    when: touched('start', item.start, moment) || touched('end', item.end, moment),
    where: Object.values(place).some(Boolean),
    price: touched('price', item.price, amount(price)),
    age: touched('ageMin', item.ageMin, amount(age)) || touched('ageMax', item.ageMax, amount(age)),
  };
  const tooLong = (Object.keys(MAX) as TextField[]).some((k) => text(k) && line(form.get(k)).length > MAX[k]);
  return { place, groups, tooLong, oldSummary: old.summary };
}
type Typed = ReturnType<typeof whatWasTyped>;
type Taken = { key: string; says: Says }[];

function check({ item }: Draft, form: RevisionForm, { place, groups, tooLong }: Typed, taken: Taken): Refusal | null {
  const listed = place.fromList && form.get('knownPlace');
  if (taken.some((x) => groups[x.key])) return 'both';
  if (listed && (place.name || place.address || place.point)) return 'place';
  if (tooLong) return 'long';

  // What we cannot use is refused: dropping it would publish something else than what the editor typed.
  const bad = (name: string, read: (v: string) => unknown) => !!form.get(name).trim() && read(form.get(name)) == null;
  const from = age(form.get('ageMin')), to = age(form.get('ageMax')), at = { lat: lat(form.get('lat')), lng: lng(form.get('lng')) };
  const booking = form.get('bookingUrl').trim();
  if (!line(form.get('title')) || bad('ageMin', age) || bad('ageMax', age) || (from != null && to != null && to < from) || bad('price', price)
    || bad('start', moment) || bad('end', moment) || (booking && !isLink(booking)) || (place.point && !nearHere(at.lat, at.lng))) return 'value';

  // Name, address, town and point are one place: whoever changes a part of it must look at the rest, or families go to the old place.
  const had = item.lat != null && item.lng != null;
  const moved = place.point && (!had || at.lat == null || at.lng == null || distanceKm(item.lat!, item.lng!, at.lat, at.lng) >= SAME_POINT_KM);
  const whole = place.name && moved && place.town && (place.address || !item.address);
  const part = place.fromList || place.name || place.address || place.town || moved;
  if ((had || at.lat != null) && !listed && !whole && part && form.get('placeOk') !== 'yes') return 'point';

  // A new first day beside the old last day (or the other way round) makes it an event of other days than anybody meant.
  const start = moment(form.get('start')), end = moment(form.get('end'));
  const oneDayMoved = (dayOf(start) !== dayOf(item.start)) !== (dayOf(end) !== dayOf(item.end));
  if (item.end && start && end && oneDayMoved && form.get('endOk') !== 'yes') return 'end';
  return null;
}

function apply(d: Draft, form: RevisionForm, { place, oldSummary }: Typed, taken: Taken, ctx: RevisionContext) {
  const i = d.item, lang = i.originalLanguage ?? 'ca';
  i.title = { [lang]: line(form.get('title')) };
  const summary = line(form.get('summary'));
  if (summary !== line(oldSummary ?? '')) { i.description = summary ? { [lang]: summary } : undefined; i.descriptionAiGenerated = false; }
  const themes = pickAllowed(form.all('themes'), ctx.themes);
  if (themes.length) i.themes = themes;
  i.ageMin = age(form.get('ageMin')); i.ageMax = age(form.get('ageMax'));
  i.price = price(form.get('price'));
  i.indoor = form.get('indoor') === 'yes';
  i.start = moment(form.get('start')); i.end = moment(form.get('end'));
  i.placeName = line(form.get('placeName')) || undefined;
  i.address = line(form.get('address')) || undefined;
  i.town = line(form.get('town')) || i.town;
  const known = place.fromList ? ctx.places.find((p) => p.id === form.get('knownPlace')) : undefined; // only when the editor chose it: it may still say the old place
  if (known) {
    i.lat = known.lat; i.lng = known.lng; i.placeName = known.name; i.address = known.address;
    if (!place.town) i.town = ctx.areaName; // the list holds places of our own area
  } else { i.lat = lat(form.get('lat')); i.lng = lng(form.get('lng')); }
  const booking = line(form.get('bookingUrl'));
  i.bookingUrl = isLink(booking) ? booking : undefined;
  for (const { key, says } of taken) takeTheirs(d, key, says);
}
