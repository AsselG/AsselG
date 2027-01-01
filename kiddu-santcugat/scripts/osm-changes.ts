// Keeps data/osm-extract.json up to date with OpenStreetMap's own daily change files (data (c) OpenStreetMap contributors, ODbL).
// Known places only: new names, new tags, drawn again, removed, restored.
// New playgrounds come with a new copy (scripts/osm_extract.py). So do moved outlines, because the daily files only have their corners: a place
// that is then more than 100 metres away goes off, and at the next refresh it waits for the editor, who sees both positions (lib/contexts/gathering/domain/differences.ts).
// Only files in this folder are used: scripts/morning-read.sh starts them from here, in the folder of the version that is live.
import { onMap, type Copy } from './osm/copy';

export { adoptIds, called, followed, isOff, onMap, startFrom, type Copy, type Element } from './osm/copy';
export { ChangeReader, type Day } from './osm/change-file';
export { applyDay, applyDays, daysBetween, daysToRead } from './osm/days';

/** A fetch that answers the pipeline's question to the live map service from our copy. Everything else goes out as usual. */
export function answerWith(real: typeof fetch, service: string, copy: Copy): typeof fetch {
  const at = new URL(service);
  return async (input, init) => {
    const u = new URL(input instanceof Request ? input.url : String(input));
    if (u.origin !== at.origin) return real(input, init);
    if (u.pathname !== at.pathname) return new Response(null, { status: 404 }); // robots.txt: we ask that site nothing
    return new Response(JSON.stringify({ ...copy, elements: onMap(copy) }), { headers: { 'content-type': 'application/json' } });
  };
}
