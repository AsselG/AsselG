import fs from 'node:fs';
import path from 'node:path';
import bundled from '../data/places.json';
import type { Place } from './contexts/gathering/domain/venues';

export { matchPlace, norm, placeAt, type Place } from './contexts/gathering/domain/venues';

/** The known venues (data/places.json); tests bring their own. */
export function loadPlaces(): Place[] {
  const p = process.env.KIDDU_PLACES_PATH;
  if (p) return JSON.parse(fs.readFileSync(path.join(process.cwd(), p), 'utf8'));
  return bundled as Place[];
}
