import { distanceKm } from '../../../geo';
import { firstText, type Draft, type DraftItem, type Says } from './draft';
import { matchPlace, norm, SAME_PLACE_KM, SAME_POINT_KM, type Place } from './venues';

/** Where the draft (as an editor left it) and its sources say something else. An editor chooses before publishing. */
export interface Difference { key: string; label: string; mine: string; theirs: { label: string; says: Says; map?: string }[] }

const day = (t: string | undefined) => (t ?? '').slice(0, 10), clock = (t: string | undefined) => (t ?? '').slice(11);
const noTime = (i: Says) => clock(i.start) === '00:00';
/** The clock time an editor filled in; a source without a time does not take it away. */
const filledIn = (theirs: Says, mine?: Says) => (noTime(theirs) && mine?.start && !noTime(mine) ? clock(mine.start) : '');
const when = (i: Says, mine?: Says) => {
  if (!i.start) return 'no date';
  if (!noTime(i)) return `${i.start.replace('T', ' ')}${i.end ? ` to ${i.end.replace('T', ' ')}` : ''}`;
  return `${day(i.start)}${i.end && day(i.end) !== day(i.start) ? ` to ${day(i.end)}` : ''} (no time given${filledIn(i, mine) ? `; ${filledIn(i, mine)} from the draft stays` : ''})`;
};
/** Kilometres between two points, when both are known. */
const apart = (a: Says, b?: Says) => (a.lat == null || a.lng == null || b?.lat == null || b.lng == null ? null : distanceKm(a.lat, a.lng, b.lat, b.lng));
/** The draft as it is now. */
type Mine = Says & Pick<DraftItem, 'type'>;
const sameSpot = (mine?: Mine) => (mine?.type === 'place' ? SAME_PLACE_KM : SAME_POINT_KM);
const where = (i: Says, mine?: Mine) => {
  const point = i.lat == null ? ' (not on the map)'
    : (apart(i, mine) ?? 0) < sameSpot(mine) ? ''
    : `, ${apart(i, mine)!.toFixed(1)} km from the draft's point (${i.lat.toFixed(4)}, ${i.lng!.toFixed(4)})`;
  return `${i.placeName ?? 'no place given'}${point}`;
};
const ages = (i: Says) => (i.ageMin == null && i.ageMax == null ? 'not given' : `${i.ageMin ?? 0} to ${i.ageMax ?? '…'}`);
/** "Pl. Joan Borràs" is "Plaça de Joan Borràs" (data/places.json). */
const samePlace = (a: string, b: string, places: Place[]) => {
  if (norm(a) === norm(b)) return true;
  const known = matchPlace(places, a)?.id;
  return !!known && known === matchPlace(places, b)?.id;
};

interface Group {
  key: string; label: string;
  show: (i: Says, mine?: Mine) => string;
  /** Nothing to choose (also when the source does not say). */
  same: (theirs: Says, mine: Mine, places: Place[]) => boolean;
  take: (theirs: Says, mine: Says) => Partial<DraftItem>;
}
const GROUPS: Group[] = [
  { key: 'title', label: 'Title', show: (i) => i.title ?? '', same: (a, b) => a.title === undefined || norm(a.title) === norm(b.title ?? ''), take: () => ({}) },
  {
    key: 'when', label: 'When', show: when,
    same: (a, b) => (noTime(a) ? day(a.start) === day(b.start) && day(a.end ?? a.start) === day(b.end ?? b.start) : a.start === b.start && (a.end ?? '') === (b.end ?? '')),
    take: (a, b) => {
      const at = filledIn(a, b), first = day(a.start), last = day(a.end ?? a.start), until = clock(b.end);
      if (!at) return { start: a.start, end: a.end };
      return { start: `${first}T${at}`, end: last !== first ? `${last}T${until || '23:59'}` : until > at ? `${first}T${until}` : undefined };
    },
  },
  {
    key: 'where', label: 'Where', show: where,
    same: (a, b, places) => samePlace(a.placeName ?? '', b.placeName ?? '', places) && (a.lat == null || a.lng == null || (apart(a, b) ?? Infinity) < sameSpot(b)),
    take: (a) => ({ placeName: a.placeName, address: a.address, lat: a.lat ?? null, lng: a.lng ?? null, ...(a.town && { town: a.town }) }),
  },
  { key: 'price', label: 'Price', show: (i) => (i.price == null ? 'not given' : `€${i.price}`), same: (a, b) => a.price == null || a.price === b.price, take: (a) => ({ price: a.price }) },
  {
    key: 'age', label: 'Age', show: ages,
    same: (a, b) => (a.ageMin == null && a.ageMax == null) || (a.ageMin === b.ageMin && a.ageMax === b.ageMax),
    take: (a) => ({ ageMin: a.ageMin, ageMax: a.ageMax }),
  },
];
const mapLink = (s: Says) => `https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=17/${s.lat}/${s.lng}`;

export function differences(d: Draft, places: Place[]): Difference[] {
  const mine: Mine = { ...d.item, title: firstText(d.item.title) };
  return GROUPS.flatMap((g) => {
    const theirs = d.sources.flatMap(({ says }) => (says && !g.same(says, mine, places)
      ? [{ label: g.show(says, mine), says, ...(g.key === 'where' && says.lat != null && { map: mapLink(says) }) }] : []));
    const unique = theirs.filter((t, n) => theirs.findIndex((x) => x.label === t.label) === n);
    return unique.length ? [{ key: g.key, label: g.label, mine: g.show(mine), theirs: unique }] : [];
  });
}

/** Puts the source's version of one difference into the draft. */
export function takeTheirs(d: Draft, key: string, says: Says) {
  if (key === 'title') d.item.title = { [d.item.originalLanguage ?? 'ca']: says.title! };
  else Object.assign(d.item, GROUPS.find((g) => g.key === key)!.take(says, { ...d.item, title: undefined }));
}

/** When and where, in one line: as the sources say now, or the draft itself when they do not say. */
export const nowSays = (d: Draft) => {
  const all = d.sources.flatMap((s) => (s.says ? [s.says] : []));
  const lines = (all.length ? all : [{ start: d.item.start, end: d.item.end, placeName: d.item.placeName }]).map((i) => `${when(i)}, ${i.placeName ?? 'no place given'}`);
  return [...new Set(lines)].join(' / ');
};
