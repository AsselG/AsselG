import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** The dependency rule of lib/contexts/README.md: rules never know where data is stored, which page asked, or what the settings file says. */
const root = path.resolve(import.meta.dirname, '../..');
const filesIn = (dir: string): string[] => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
const code = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
/** What a file needs when it runs; types disappear. */
const importsOf = (file: string) => [...code(file).matchAll(/^(?:import|export)\s(?!type\b)(?:[^;'"]*?\bfrom\s*)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/gm)].map((m) => m[1] ?? m[2]);
function resolve(from: string, name: string): string | null {
  const base = name.startsWith('@/') ? name.slice(2) : name.startsWith('.') ? path.posix.join(path.posix.dirname(from), name) : null;
  return base && ([base, `${base}.ts`, `${base}.tsx`].find((f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile()) ?? null);
}
/** Everything a file reaches, also through other files: packages by name, our own files by path. */
function reach(file: string, seen = new Set<string>()): Set<string> {
  for (const name of importsOf(file)) {
    const own = resolve(file, name);
    if (seen.has(own ?? name)) continue;
    seen.add(own ?? name);
    if (own && /\.tsx?$/.test(own)) reach(own, seen);
  }
  return seen;
}

const contexts = filesIn('lib/contexts');
const names = [...new Set(contexts.map((f) => f.split('/')[2]))].filter((n) => n !== 'shared' && !n.includes('.')).sort();
const domain = contexts.filter((f) => f.includes('/domain/') || f.includes('/shared/'));
const application = [...contexts.filter((f) => f.includes('/application/')), ...filesIn('pipeline/gather')];
const adapters = contexts.filter((f) => f.includes('/adapters/'));

describe('the rules do not depend on the outside', () => {
  it('finds the files it is about', () => {
    expect(domain.length).toBeGreaterThan(8);
    expect(application.length).toBeGreaterThan(10);
    expect(adapters).toHaveLength(3);
    expect(names).toEqual(['catalogue', 'community', 'gathering', 'party']);
    expect([...reach('lib/social.ts')]).toEqual(expect.arrayContaining(['lib/store.ts', 'node:fs/promises', 'lib/contexts/community/domain/plan.ts'])); // it does follow imports
  });
  for (const file of domain) {
    it(`${file}: only other rules and plain helpers`, () => {
      const other = [...reach(file)].filter((x) => !domain.includes(x) && !['node:crypto', 'lib/time.ts', 'lib/geo.ts'].includes(x));
      expect(other).toEqual([]);
      expect(code(file)).not.toMatch(/process\.env|new Date\(\)|Date\.now\(\)/);
    });
  }
  for (const file of application) {
    it(`${file}: the outside only through ports`, () => {
      const outside = [...reach(file)].filter((x) => adapters.includes(x) || /^(next|react|server-only|yaml|@netlify|@anthropic-ai|node:(?!crypto))/.test(x) || /^lib\/(store|config|places|server-context|generated|party|social|cleanup|catalogue|casals|gathering)|^data\//.test(x));
      expect(outside).toEqual([]);
      expect(code(file)).not.toMatch(/process\.env|new Date\(\)|Date\.now\(\)/);
    });
  }
  it('the contexts do not know each other', () => {
    const crossing = contexts.flatMap((f) => [...reach(f)].filter((x) => x.startsWith('lib/contexts/') && ![f.split('/')[2], 'shared'].includes(x.split('/')[2])).map((x) => `${f} → ${x}`));
    expect(crossing).toEqual([]);
  });
  it('what runs in the browser never brings the store along', () => {
    const browser = [...filesIn('components'), ...filesIn('app')].filter((f) => /^'use client'/.test(code(f)));
    expect(browser.length).toBeGreaterThan(5);
    expect(browser.flatMap((f) => [...reach(f)].filter((x) => /^(node:|server-only$|next\/headers$)|^lib\/store/.test(x)).map((x) => `${f} → ${x}`))).toEqual([]);
  });
  it('the map script stands on its own: it is started inside the version that is live', () => {
    expect([...reach('scripts/osm-changes.ts')].filter((x) => !x.startsWith('scripts/osm/') && x !== 'node:crypto')).toEqual([]);
  });
  it('only the entry files choose the store', () => {
    const users = ['lib', 'pipeline', 'app', 'components'].flatMap(filesIn).filter((f) => importsOf(f).some((n) => adapters.includes(resolve(f, n) ?? '')));
    expect(users.sort()).toEqual(['lib/cleanup.ts', 'lib/gathering.ts', 'lib/party.ts', 'lib/social.ts']);
  });
});
