import { afterEach, describe, expect, it, vi } from 'vitest';
import { siteConfig } from '../../lib/config';
import { testHooksOn } from '../../lib/test-hooks';

// Test hooks (fixed clock, config overrides) can delete or change real data, so they must never work
// where real data lives, even if someone sets KIDDU_TEST_HOOKS=1 on Netlify by mistake.
afterEach(() => vi.unstubAllEnvs());
const override = JSON.stringify({ parties: { delete_days_after_party: 0 } });

describe('test hooks only work on a test machine', () => {
  it('work locally when switched on', () => {
    vi.stubEnv('KIDDU_TEST_HOOKS', '1');
    vi.stubEnv('KIDDU_SITE_OVERRIDES', override);
    expect(testHooksOn()).toBe(true);
    expect(siteConfig().parties?.delete_days_after_party).toBe(0);
  });
  for (const [name, value] of [['NETLIFY_BLOBS_CONTEXT', 'x'], ['AWS_LAMBDA_FUNCTION_NAME', 'x'], ['NETLIFY', 'true'], ['KIDDU_BLOBS_SITE_ID', 'x']]) {
    it(`are ignored when ${name} is set (real data)`, () => {
      vi.stubEnv('KIDDU_TEST_HOOKS', '1');
      vi.stubEnv('KIDDU_SITE_OVERRIDES', override);
      vi.stubEnv(name, value);
      expect(testHooksOn()).toBe(false);
      expect(siteConfig().parties?.delete_days_after_party).not.toBe(0);
    });
  }
  it('are off by default', () => {
    vi.stubEnv('KIDDU_TEST_HOOKS', '');
    expect(testHooksOn()).toBe(false);
  });
});
