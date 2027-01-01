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
const domain = contexts.filter((f) => f.includes('/domain/') || f.includes('/shared/'));
const application = [...contexts.filter((f) => f.includes('/application/')), ...filesIn('pipeline/gather')];
const adapters = contexts.filter((f) => f.includes('/adapters/'));

describe('the rules do not depend on the outside', () => {
  it('finds the files it is about', () => {
    expect(domain.length).toBeGreaterThan(8);
    expect(application.length).toBeGreaterThan(10);
    expect(adapters).toHaveLength(2);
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
      const outside = [...reach(file)].filter((x) => adapters.includes(x) || /^(next|react|server-only|yaml|@netlify|@anthropic-ai|node:(?!crypto))/.test(x) || /^lib\/(store|config|places|server-context|generated|party)|^data\//.test(x));
      expect(outside).toEqual([]);
      expect(code(file)).not.toMatch(/process\.env|new Date\(\)|Date\.now\(\)/);
    });
  }
  it('the two contexts do not know each other', () => {
    const crossing = contexts.filter((f) => [...reach(f)].some((x) => x.startsWith(f.includes('/gathering/') ? 'lib/contexts/community/' : 'lib/contexts/gathering/')));
    expect(crossing).toEqual([]);
  });
  it('only the two entry files choose the store', () => {
    const users = ['lib', 'pipeline', 'app', 'components'].flatMap(filesIn).filter((f) => importsOf(f).some((n) => adapters.includes(resolve(f, n) ?? '')));
    expect(users.sort()).toEqual(['lib/gathering.ts', 'lib/social.ts']);
  });
});
