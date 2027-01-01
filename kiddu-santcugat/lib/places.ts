import bundled from '../data/places.json';
import { bundledOr } from './bundled';
import type { Place } from './contexts/gathering/domain/venues';

export { matchPlace, norm, placeAt, type Place } from './contexts/gathering/domain/venues';

/** The known venues (data/places.json); tests bring their own. */
export const loadPlaces = () => bundledOr<Place[]>('KIDDU_PLACES_PATH', bundled);
