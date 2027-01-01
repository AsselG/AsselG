// Round 18, P2: many new copies of the map after each other, with outlines that moved, were drawn again or removed, and refreshes that stop half-way.
// A place the site shows must be where the newest copy has it (about 100 metres, and a little for the outline). Pure logic, no store, no network.
//   npx tsx docs/reviews/probes/round18-adopt.mts [worlds] [half]      half: refreshes may stop half-way
// FAR: shown more than 150 m from where the newest adopted copy has it. GONE: shown, but its object is not on the map. TWICE: two public places at one object.
// UNNAMED: it went off and no message said so. NEVER: on the map for three refreshes, and neither shown nor waiting.
const { applyDay, isOff = (e: any) => !!e.lost, onMap, startFrom } = await import(`${process.env.SCRIPTS ?? `${import.meta.dirname}/../../../scripts`}/osm-changes.ts`);
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
const worlds = Number(process.argv[2] ?? 4000), half = process.argv[3] === 'half', bad: Record<string, number> = {}, first: Record<string, string> = {}; let shown = 0, wentOff = 0, back = 0, far = 0;
type O = { id: number; lat: number; name: string }; const dayOf = (n: number) => new Date(Date.parse('2027-01-01T00:00Z') + n * 864e5).toISOString().slice(0, 10);
const el = (o: O) => ({ type: 'way', id: o.id, tags: { leisure: 'playground', name: o.name }, center: { lat: o.lat, lon: 2.08 }, bounds: { minlat: o.lat - 1e-4, maxlat: o.lat + 1e-4, minlon: 2.0799, maxlon: 2.0801 } });
const copyOf = (w: O[], n: number) => ({ credit: '', area: '', date: dayOf(n), elements: w.map(el) });
for (let k = 0; k < worlds; k++) {
  let next = 100, world: O[] = [0, 1, 2, 3].map((i) => ({ id: i + 1, lat: Number((41.4 + i * 0.01).toFixed(6)), name: `P${i}` })), built = copyOf(world, 0), kept: any = null, log: string[] = [], absent = new Map<string, number>();
  const snaps = [world.map((o) => ({ ...o }))], site = new Map<string, number>(); // what families see: place -> latitude. An editor publishes what waits at the position the copy has
  for (let n = 1; n <= 8; n++) {
    const found = new Map<string, any>(), drawn = new Map<string, any>();
    for (const o of [...world]) { const x = rnd(); if (x < 0.1) { o.lat = Number((o.lat + pick([0.018, -0.018, 0.0008, 0.0008, 0.0005])).toFixed(6)); log.push(`d${n} ${o.id} moves to ${o.lat}`); }
      else if (x < 0.17) { world = world.filter((y) => y !== o); found.set(`way/${o.id}`, { version: 9, tags: null }); const at = o.lat + pick([0, 0, 0.0002, 0.02]), nu = { id: next++, lat: Number(at.toFixed(6)), name: o.name }; world.push(nu); drawn.set(`way/${nu.id}`, { key: `way/${nu.id}`, version: 1, tags: el(nu).tags, members: [], at: [[nu.lat, 2.08]] }); log.push(`d${n} ${o.id} drawn again as ${nu.id} at ${nu.lat}`); }
      else if (x < 0.2) { world = world.filter((y) => y !== o); found.set(`way/${o.id}`, { version: 9, tags: null }); log.push(`d${n} ${o.id} removed`); } }
    snaps.push(world.map((o) => ({ ...o })));
    let adopted: O[] | null = null; if (rnd() < 0.35) { adopted = snaps[n]; built = copyOf(adopted, n); log.push(`d${n} new copy`); }
    const before = kept, copy = startFrom(built, kept), stop = half && rnd() < 0.3; // the changes of a day the copy already has are read again, as in daysToRead
    const names = (c: any) => new Map(onMap(c).map((e: any) => [`${e.type}/${e.id}`, e])), was = names(before ?? built), after = applyDay(copy, { found, drawn } as never, dayOf(n), 180), is = names(after);
    const said = new Set([...was.keys()].filter((id) => !is.has(id))); kept = stop ? { ...after, partial: true } : after;
    const hit = (what: string, id: string) => { bad[what] = (bad[what] ?? 0) + 1; first[what] ??= `world ${k} day ${n} ${id}: site ${site.get(id)} copy ${JSON.stringify(after.elements.find((e: any) => `${e.type}/${e.id}` === id))} | ${log.join('; ')}`; };
    (kept as any).said = new Set([...(before?.partial ? before.said ?? [] : []), ...said]);
    if (stop) { log.push(`d${n} stopped half-way`); continue; }
    for (const id of [...site.keys()]) if (!is.has(id)) { site.delete(id); wentOff++; if (!kept.said.has(id)) hit('UNNAMED', id); }
    for (const [id, e] of is as Map<string, any>) { if (!site.has(id)) { if (absent.has(id)) back++; site.set(id, e.center.lat); } }
    const objects = new Map<string, string>();
    for (const [id, lat] of site) { shown++; const e = is.get(id) as any, obj = e.now ?? id, real = world.find((o) => `way/${o.id}` === obj);
      if (!real) hit('GONE', id); if (objects.has(obj)) hit('TWICE', id); objects.set(obj, id);
      if (adopted && real) { const a = adopted.find((o) => o.id === real.id); if (a && Math.abs(a.lat - lat) > 0.00135) { far++; hit(Math.abs(a.lat - lat) > 0.005 ? 'FAR' : 'FAR a little', id); } } }
    for (const e of after.elements) { const id = `${e.type}/${e.id}`; if (isOff(e) && !e.lost && world.some((o) => `way/${o.id}` === (e.now ?? id))) { absent.set(id, (absent.get(id) ?? 0) + 1); if (absent.get(id)! > 3) hit('NEVER', id); } else if (isOff(e)) absent.set(id, 0); }
  }
}
console.log(JSON.stringify({ worlds, half, shown, wentOff, back, violations: bad }, null, 1)); for (const [k, v] of Object.entries(first)) console.log(k, v.slice(0, 900));
