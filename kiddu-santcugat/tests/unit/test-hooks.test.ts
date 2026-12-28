import { afterEach, describe, expect, it, vi } from 'vitest';
import { siteConfig } from '../../lib/config';
import { now } from '../../lib/server-context';
import { now as pipelineNow } from '../../pipeline/run';
import { testHooksOn } from '../../lib/test-hooks';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => (k === 'kiddu_now' ? { value: '2027-02-01T00:00' } : undefined) }) }));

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
  it('the clock cookie and the pipeline clock follow the same rule', async () => {
    vi.stubEnv('KIDDU_TEST_HOOKS', '1');
    vi.stubEnv('KIDDU_NOW', '2027-02-01T00:00');
    expect([await now(), pipelineNow()]).toEqual(['2027-02-01T00:00', '2027-02-01T00:00']);
    vi.stubEnv('NETLIFY', 'true');
    expect(await now()).not.toBe('2027-02-01T00:00');
    expect(pipelineNow()).not.toBe('2027-02-01T00:00');
  });
  it('are off by default', () => {
    vi.stubEnv('KIDDU_TEST_HOOKS', '');
    expect(testHooksOn()).toBe(false);
  });
});
