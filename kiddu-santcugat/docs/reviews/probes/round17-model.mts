// Round 17: a made-up map with positions, edited at random for 8 days and read in two refreshes. Pure logic, no store, no network.
//   npx tsx docs/reviews/probes/round17-model.mts [worlds] [in|out]     out: things can also move out of the area of the copy
// FAR: a shown place whose object is now more than 150 m away. GONE: its object does not exist, or is something else. TWICE: one object for two places.
// BACK: a known object that exists on its old spot is not shown.
const S = process.env.SCRIPTS ?? `${import.meta.dirname}/../../../scripts`;
const { ChangeReader, applyDays, onMap } = await import(`${S}/osm-changes.ts`);
type Copy = import('../../../scripts/osm-changes').Copy;
let seed = 1; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
type O = { t: 'node' | 'way' | 'relation'; id: number; v: number; tags: Record<string, string> | null; lat: number; line?: number; members?: string[] };
const key = (o: O) => `${o.t}/${o.id}`, kind = (t: O['tags']) => (!t ? '' : t.leisure === 'playground' ? 'pg' : t.leisure === 'park' || t.place === 'square' ? 'green' : t.amenity ?? '');
const tagx = (o: O) => Object.entries(o.tags ?? {}).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('');
const worlds = Number(process.argv[2] ?? 3000), out = process.argv[3] === 'out', bad: Record<string, number> = {}, first: Record<string, string> = {}; let shownN = 0, again = 0, lost = 0;
for (let w = 1; w <= worlds; w++) {
  seed = w * 7919; let next = 1000, cs = 10;
  const start: O[] = [{ leisure: 'park', name: 'P1' }, { place: 'square', name: 'P2' }, { leisure: 'playground' }, { amenity: 'library', name: 'L' }, { amenity: 'library', name: 'M' }].map((tags, i) => ({ t: i === 4 ? 'node' : 'way', id: i + 1, v: 1, tags: tags as Record<string, string>, lat: 41.44 + i * 0.01 }));
  const world = new Map(start.map((o) => [key(o), structuredClone(o)]));
  let copy: Copy = { credit: '', area: 'a', date: '2027-01-01', elements: start.map((o) => ({ type: o.t, id: o.id, tags: { ...o.tags! }, center: { lat: o.lat, lon: 2.08 } })) };
  const files: string[] = [], log: string[] = [];
  for (let d = 0; d < 8; d++) {
    const ed: { r: number; id: number; v: number; s: string }[] = [], put = (r: number, id: number, v: number, op: string, x: string) => ed.push({ r, id, v, s: `<${op}>${x}</${op}>` });
    const write = (o: O, op: string) => { log.push(`d${d} ${op} ${key(o)} v${o.v} ${JSON.stringify(o.tags)} lat ${o.lat.toFixed(4)}`);
      if (o.t === 'node') return put(0, o.id, o.v, op, `<node id="${o.id}" version="${o.v}" changeset="${cs}" lat="${o.lat.toFixed(7)}" lon="2.0800000">${tagx(o)}</node>`);
      const corner = o.id * 1000; if (op === 'create') { put(0, corner, 1, 'create', `<node id="${corner}" version="1" changeset="${cs}" lat="${o.lat.toFixed(7)}" lon="2.0800000"/>`); if (o.line) put(1, o.line, 1, 'create', `<way id="${o.line}" version="1" changeset="${cs}"><nd ref="${corner}"/></way>`); }
      put(o.t === 'way' ? 1 : 2, o.id, o.v, op, `<${o.t} id="${o.id}" version="${o.v}" changeset="${cs}">${o.t === 'way' ? `<nd ref="${corner}"/>` : [...(o.line ? [`way/${o.line}`] : []), ...o.members!].map((x) => `<member type="way" ref="${x.split('/')[1]}" role="outer"/>`).join('')}${tagx(o)}</${o.t}>`); };
    for (let k = Math.floor(rnd() * 5); k > 0; k--) { cs++;
      const old = pick([...world.values()]), a = rnd(), base = pick(start), where = () => { const far = pick([41.445, 41.455, 41.465, 41.475]); return pick([base.lat, base.lat + 0.0001, far, far, ...(out ? [43] : [])]); };
      if (a < 0.3 && old.tags) { old.v++; old.tags = null; write(old, 'delete'); }
      else if (a < 0.4 && old.tags) { old.v++; old.tags = { building: 'yes' }; write(old, 'modify'); }
      else if (a < 0.55) { old.v++; old.tags = { ...(start.find((s) => key(s) === key(old)) ?? base).tags! }; write(old, 'modify'); }
      if (a > 0.35 && a < 0.6) { const n = pick([...world.values()].filter((o) => o.t === 'node' && o.tags).concat([])); if (n) { n.v++; n.lat = where(); write(n, 'modify'); } }
      if (a > 0.5) { const t = pick(['node', 'way', 'relation'] as const), id = next++, holds = t === 'relation' && rnd() < 0.5 && base.t === 'way', o: O = { t, id, v: 1, tags: { ...base.tags! }, lat: holds ? base.lat : where(), members: holds ? [key(base)] : [], ...(t === 'relation' && !holds && { line: next++ }) }; world.set(key(o), o); write(o, 'create'); }
    }
    files.push(`<osmChange>${ed.sort((x, y) => x.r - y.r || x.id - y.id || x.v - y.v).map((x) => x.s).join('')}</osmChange>`);
  }
  const read = async (n: number, c: Copy) => { const r = new ChangeReader(c), size = pick([61, 1 << 16]); for (let i = 0; i < files[n].length; i += size) r.push(files[n].slice(i, i + size)); r.end(); return r; };
  const cut = Math.floor(rnd() * 8), day = (n: number) => `2027-01-${String(n + 2).padStart(2, '0')}`;
  copy = (await applyDays(copy, Array.from({ length: cut + 1 }, (_, i) => i), day(cut), 180, read)).next;
  copy = (await applyDays(copy, Array.from({ length: 8 - cut }, (_, i) => cut + i), day(7), 180, read)).next;
  const fail = (what: string, k: string) => { bad[what] = (bad[what] ?? 0) + 1; first[what] ??= `world ${w}, cut ${cut}, ${k}\n  ${log.join('\n  ')}`; }, shown = onMap(copy), used = new Set<string>();
  lost += copy.elements.length - shown.length;
  for (const e of shown) { shownN++; if (e.now) again++; const k = e.now ?? `${e.type}/${e.id}`, o = world.get(k)!, was = start.find((s) => key(s) === `${e.type}/${e.id}`)!;
    if (kind(o.tags) !== kind(was.tags)) fail('GONE', k); else if (Math.abs(o.lat - was.lat) > 0.00135) fail('FAR', k); if (used.has(k)) fail('TWICE', k); used.add(k); }
  for (const s of start) { const o = world.get(key(s))!; if (kind(o.tags) === kind(s.tags) && Math.abs(o.lat - s.lat) < 0.0003 && !shown.some((e) => `${e.type}/${e.id}` === key(s))) fail('BACK', key(s)); }
}
console.log({ worlds, out, shown: shownN, drawnAgain: again, offTheMap: lost, violations: bad }); for (const [k, v] of Object.entries(first)) console.log(k, v);
