/** Known venues with coordinates. The pipeline places events on the map only when it recognises the venue. */
export interface Place { id: string; name: string; aliases: string[]; address: string; lat: number; lng: number }

/** Text without accents, capitals or signs, to compare names. */
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The known place that stands exactly at this point, as the review form's list shows it. */
export const placeAt = (places: Place[], at: { lat: number | null; lng: number | null }) => places.find((p) => p.lat === at.lat && p.lng === at.lng);

/** Finds a known place whose name or alias appears in the place name or address the source gave. */
export function matchPlace(places: Place[], ...texts: (string | null | undefined)[]): Place | null {
  const hay = texts.filter(Boolean).map((x) => ` ${norm(x!)} `);
  for (const p of places) {
    for (const a of [p.name, ...p.aliases]) {
      const n = ` ${norm(a)} `;
      if (n.trim() && hay.some((h) => h.includes(n))) return p;
    }
  }
  return null;
}

/** A point somewhere in Catalonia; anything else is a mistake. */
export const nearHere = (lat: number | null, lng: number | null) => lat != null && lng != null && lat >= 40 && lat <= 43 && lng >= 0 && lng <= 4;

/** Two points closer than this are the same spot. */
export const SAME_POINT_KM = 0.15;
/** The same for a playground, park or library on the map: nearer than what scripts/osm takes for "moved" (MOVED, about 100 metres), or a moved one comes back in silence. */
export const SAME_PLACE_KM = 0.05;
