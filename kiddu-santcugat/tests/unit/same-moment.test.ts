import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getStore } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-same-'));
process.env.KIDDU_STORE_DIR = path.join(dir, 'files');
const { BlobsKV, store } = await import('../../lib/store');
const { addGuests, createHostedParty, getParty, postUpdate, updateDetails, deleteParty } = await import('../../lib/party');

/** Reviews 2026-12-20 (11, 12) and 2026-12-28 (m2): two people saving at the same moment must both count. */
describe('update() on Netlify Blobs (their own local server)', () => {
  let server: BlobsServer, kv: InstanceType<typeof BlobsKV>, real: ReturnType<typeof getStore>;
  beforeAll(async () => {
    server = new BlobsServer({ directory: path.join(dir, 'blobs'), token: 't' });
    const { port } = await server.start();
    const s = getStore({ name: 'kiddu', siteID: 's', token: 't', edgeURL: `http://localhost:${port}` });
    // Netlify's hosted store gives the version with getMetadata (checked 2026-12-28); this local server only in list().
    const getMetadata = async (k: string) => { const m = await s.getMetadata(k); return m && { ...m, etag: (await s.list({ prefix: k })).blobs.find((b) => b.key === k)!.etag }; };
    real = Object.assign(Object.create(s) as typeof s, { getMetadata });
    kv = new BlobsKV(undefined, async () => real as never);
  });
  afterAll(() => server.stop());

  it('makes, changes and refuses, like the file store', async () => {
    expect(await kv.update<number>('a', (n) => (n ?? 0) + 1)).toBe(1);
    expect(await kv.update<number>('a', (n) => (n ?? 0) + 1)).toBe(2);
    expect(await kv.update<number>('a', () => null)).toBeNull();
    expect(await kv.get('a')).toBe(2);
  });
  it('starts again from the new value when someone else wrote in between', async () => {
    await kv.set('b', ['first']);
    let raced = false;
    const slow = new BlobsKV(undefined, async () => Object.assign(Object.create(real), { setJSON: async (...args: Parameters<typeof real.setJSON>) => {
      if (!raced) { raced = true; await kv.set('b', ['first', 'other phone']); }
      return real.setJSON(...args);
    } }) as never);
    await slow.update<string[]>('b', (l) => [...(l ?? []), 'mine']);
    expect(await kv.get('b')).toEqual(['first', 'other phone', 'mine']);
  });
});

it('if the store keeps refusing, the answer is still written', async () => {
  const data: Record<string, unknown> = {};
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const kv = new BlobsKV(undefined, async () => ({
    getMetadata: async (k: string) => (k in data ? { etag: 'W/"1"', metadata: {} } : null), get: async (k: string) => data[k],
    setJSON: async (k: string, v: unknown, o?: object) => { if (o) return { modified: false }; data[k] = v; return { modified: true }; },
  }) as never);
  expect(await kv.update<string>('x', () => 'Severe nut allergy')).toBe('Severe nut allergy');
  expect(data.x).toBe('Severe nut allergy');
  vi.restoreAllMocks();
});

describe('two host phones', () => {
  const NOW = '2026-12-28T10:00', details = { honoree: 'Laia', start: '2099-01-15T17:30', venue: 'Park', menu: ['Pizza'] };
  const made = async () => (await createHostedParty(details, ['Pau'], NOW))!.party;
  it('details, an update and new children saved from the same old page all stay', async () => {
    const { id } = await made();
    const [a, b, c] = await Promise.all([getParty(id, NOW), getParty(id, NOW), getParty(id, NOW)]);
    await Promise.all([updateDetails(a!, { ...details, venue: 'Salting' }, NOW), postUpdate(b!, 'Bring socks', NOW), addGuests(c!, ['Ona', 'pau'])]);
    const p = (await getParty(id, NOW))!;
    expect(p.venue).toBe('Salting');
    expect(p.updates?.map((u) => u.text)).toEqual(['Bring socks']);
    expect(p.changes?.map((x) => x.what)).toEqual(['place']);
    expect(p.guests.map((g) => g.child)).toEqual(['Pau', 'Ona']);
  });
  it('a change saved after the event was deleted does not bring it back', async () => {
    const p = await made();
    await deleteParty(p.id);
    await postUpdate(p, 'Hello?', NOW);
    expect(await store().get(`party:${p.id}`)).toBeNull();
  });
  it('the daily limit holds when many are made at once', async () => {
    const day = '2026-03-03T10:00';
    await store().set('partynew:2026-03-03', 197); // limit in config: 200
    const r = await Promise.all(Array.from({ length: 8 }, () => createHostedParty(details, [], day)));
    expect(r.filter(Boolean)).toHaveLength(3);
  });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
