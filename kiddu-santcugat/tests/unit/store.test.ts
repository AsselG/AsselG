import { describe, expect, it } from 'vitest';
import { BlobsKV } from '../../lib/store';

/**
 * Inside Netlify functions, Blobs get() on a key that does not exist never resolves
 * (seen in production 2026-12-19: every missing party or class link hung for 30 s, then 502).
 * getMetadata() answers null at once. This fake store behaves the same way.
 */
function hangingStore(data: Record<string, unknown>) {
  return {
    get: (k: string) => (k in data ? Promise.resolve(data[k]) : new Promise(() => {})),
    getMetadata: (k: string) => Promise.resolve(k in data ? { etag: '1', metadata: {} } : null),
    setJSON: async (k: string, v: unknown) => { data[k] = v; },
    delete: async (k: string) => { delete data[k]; },
    list: async ({ prefix }: { prefix?: string } = {}) => ({ blobs: Object.keys(data).filter((k) => k.startsWith(prefix ?? '')).map((key) => ({ key, etag: '1' })), directories: [] }),
  };
}

const within = <T,>(p: Promise<T>, ms = 500) => Promise.race([p, new Promise<never>((_, j) => setTimeout(() => j(new Error(`no answer within ${ms} ms`)), ms))]);

describe('BlobsKV', () => {
  it('answers null for a missing key instead of hanging', async () => {
    const kv = new BlobsKV(undefined, async () => hangingStore({}) as never);
    await expect(within(kv.get('party:missing'))).resolves.toBeNull();
  });
  it('still reads a key that exists', async () => {
    const kv = new BlobsKV(undefined, async () => hangingStore({ 'party:a': { id: 'a' } }) as never);
    await expect(within(kv.get('party:a'))).resolves.toEqual({ id: 'a' });
  });
});
