// Round 16: a made-up map world, edited at random for some days. Pure logic, no store, no network.
//   npx tsx docs/reviews/probes/round16-model.mts [worlds]
// SAFE: what is shown points to an object that exists at the end, with the same kind. BACK: a known object that exists at the end is shown.
import { ChangeReader, applyDays, onMap, type Copy } from '../../../scripts/osm-changes';
let seed = 1; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
type O = { key: string; v: number; tags: Record<string, string> | null; members: string[]; lat: number };
const kind = (t: O['tags']) => (!t ? '' : t.leisure === 'playground' ? 'playground' : t.leisure === 'park' || t.place === 'square' ? 'green' : 'other');
const xml = (o: O, cs: number, op: string) => { const [t, id] = o.key.split('/'), n = Number(id) * 100;
  const body = (t === 'way' ? `<nd ref="${n}"/>` : o.members.map((m) => `<member type="way" ref="${m.split('/')[1]}" role="outer"/>`).join('')) + Object.entries(o.tags ?? {}).map(([k, v]) => `<tag k="${k}" v="${v}"/>`).join('');
  return `<${op}><${t} id="${id}" version="${o.v}" changeset="${cs}">${body}</${t}></${op}>`; };
const nodeOf = (o: O) => `<create><node id="${Number(o.key.split('/')[1]) * 100}" version="1" changeset="1" lat="${o.lat.toFixed(7)}" lon="2.0800000"/></create>`;
const worlds = Number(process.argv[2] ?? 3000), bad: Record<string, number> = {}, first: Record<string, string> = {}; let shownN = 0, redrawn = 0;
for (let w = 1; w <= worlds; w++) {
  seed = w * 7919; const world = new Map<string, O>(); let next = 100, cs = 10;
  for (const [i, tags] of [{ leisure: 'park', name: 'P1' }, { place: 'square', name: 'P2' }, { leisure: 'playground' }, { leisure: 'playground', name: 'G' }].entries()) world.set(`way/${i + 1}`, { key: `way/${i + 1}`, v: 1, tags, members: [], lat: 41.47 + i * 0.01 });
  const known = [...world.keys()], start = structuredClone([...world.values()]);
  let copy: Copy = { credit: '', area: 'a', date: '2027-01-01', elements: start.map((o) => ({ type: 'way', id: Number(o.key.slice(4)), tags: { ...o.tags! }, center: { lat: o.lat, lon: 2.08 } })) };
  const files: string[] = [], log: string[] = [];
  for (let d = 0; d < 8; d++) {
    const nodes: string[] = [], edits: { o: O; s: string }[] = [];
    for (let k = Math.floor(rnd() * 5); k > 0; k--) { cs++;
      const old = pick([...world.values()]), a = rnd(), touch = (o: O, op: string) => { edits.push({ o: { ...o }, s: xml(o, cs, op) }); log.push(`d${d} ${op} ${o.key} v${o.v} ${JSON.stringify(o.tags)} cs${cs}`); };
      const base = pick(start);
      if (a < 0.35 && old.tags) { old.v++; old.tags = null; touch(old, 'delete'); }
      else if (a < 0.45 && old.tags) { old.v++; old.tags = { 'disused:leisure': 'x' }; touch(old, 'modify'); }
      else if (a < 0.6) { old.v++; old.tags = { ...pick(start.filter((s) => s.key === old.key).concat(base)).tags! }; touch(old, 'modify'); }
      if (a > 0.5) { const id = next++, group = rnd() < 0.4, o: O = { key: `${group ? 'relation' : 'way'}/${id}`, v: 1, tags: { ...base.tags! }, members: group ? [pick([base.key, 'way/1', old.key])] : [], lat: base.lat }; world.set(o.key, o); if (!group) nodes.push(nodeOf(o)); touch(o, 'create'); }
    }
    edits.sort((x, y) => x.o.key.split('/')[0] < y.o.key.split('/')[0] ? 1 : x.o.key.split('/')[0] > y.o.key.split('/')[0] ? -1 : Number(x.o.key.split('/')[1]) - Number(y.o.key.split('/')[1]) || x.o.v - y.o.v); // as in the real files: ways, relations; by number, by version
    files.push(`<osmChange version="0.6">${nodes.join('')}${edits.map((e) => e.s).join('')}</osmChange>`);
  }
  const read = async (n: number, c: Copy) => { const r = new ChangeReader(c), size = pick([37, 1 << 16]); for (let i = 0; i < files[n].length; i += size) r.push(files[n].slice(i, i + size)); r.end(); return r; };
  const cut = Math.floor(rnd() * 8), day = (n: number) => `2027-01-${String(n + 2).padStart(2, '0')}`; // two refreshes; the last day of the first one is read twice, as the script does
  copy = (await applyDays(copy, Array.from({ length: cut + 1 }, (_, i) => i), day(cut), 180, read)).next;
  copy = (await applyDays(copy, Array.from({ length: 8 - cut }, (_, i) => cut + i), day(7), 180, read)).next;
  const fail = (what: string, k: string) => { bad[what] = (bad[what] ?? 0) + 1; first[what] ??= `world ${w}, cut ${cut}, ${k}\n  ${log.join('\n  ')}`; };
  const shown = onMap(copy), used = new Set<string>();
  for (const e of shown) { shownN++; if (e.now) redrawn++; const k = e.now ?? `${e.type}/${e.id}`, o = world.get(k)!, was = start.find((s) => s.key === `${e.type}/${e.id}`)!;
    if (kind(o.tags) !== kind(was.tags)) fail('SAFE', k); if (used.has(k)) fail('TWICE', k); used.add(k); }
  for (const k of known) if (kind(world.get(k)!.tags) === kind(start.find((s) => s.key === k)!.tags) && !shown.some((e) => `${e.type}/${e.id}` === k)) fail('BACK', k);
}
console.log({ worlds, shown: shownN, drawnAgain: redrawn, violations: bad }); for (const [k, v] of Object.entries(first)) console.log(k, v);
