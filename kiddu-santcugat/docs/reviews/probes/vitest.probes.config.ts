// Probes of the 2026-12-28 independent review. Run: npx vitest run -c docs/reviews/probes/vitest.probes.config.ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../../..');
export default defineConfig({
  root,
  test: { include: ['docs/reviews/probes/**/*.probe.ts'] },
  resolve: { alias: { '@': root, 'server-only': path.resolve(root, 'tests/unit/empty.ts') } },
});
