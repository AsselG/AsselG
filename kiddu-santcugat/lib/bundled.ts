import fs from 'node:fs';
import path from 'node:path';

/** Data that comes with the site. Tests name another file in an environment variable. */
export function bundledOr<T>(variable: string, bundled: unknown): T {
  const p = process.env[variable];
  return p ? JSON.parse(fs.readFileSync(path.join(process.cwd(), p), 'utf8')) : (bundled as T);
}
