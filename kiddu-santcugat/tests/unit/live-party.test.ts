import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-live-party-'));
process.env.KIDDU_STORE_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const { store } = await import('../../lib/store');
const { answer, getParty, hostKeyMatches, partyImage, purgePartyIfExpired } = await import('../../lib/party');
const { counts, foodTotals, partyIcs, partyTitle } = await import('../../lib/party-logic');

/**
 * A real birthday party is live on production (15 Jan 2027, created 2026-12-19, 11 children invited,
 * answers coming in). These documents have exactly the shape it was stored with, with made-up names.
 * Any change to the party code must keep reading them: no migration can run on a live event.
 * Party freeze: see CLAUDE.md.
 */
const ID = 'LiVePaRtY0001234';
const HOST_KEY = 'host-key-of-the-live-party';
const hash = (await import('node:crypto')).createHash('sha256').update(HOST_KEY).digest('hex');
const doc = {
  kind: 'birthday', honoree: 'Nina', age: 6, hostName: 'Mama', start: '2027-01-15T17:30', end: '20:00',
  venue: 'Test Jump Park', address: 'Carrer de Prova 1, Rubí', rsvpBy: '2027-01-08', menu: ['Pizza', 'Pasta', 'Nuggets'],
  id: ID, createdAt: '2026-12-19T21:10', hostKeyHash: hash, image: { id: 'ImG0001', type: 'image/jpeg' },
  updates: [{ id: 'up0001', at: '2026-12-19T21:30', text: 'Grip socks needed' }], changes: [],
  invited: Array.from({ length: 11 }, (_, i) => ({ id: `g${String(i).padStart(5, '0')}`, child: `Child ${i + 1}` })),
};
const ans = (i: number, extra: Record<string, unknown> = {}) => ({
  id: `g${String(i).padStart(5, '0')}`, child: `Child ${i + 1}`, status: 'yes', siblings: [], adults: 1, food: 'Pizza',
  parent: `Parent ${i + 1}`, answeredAt: '2026-12-20T09:00', answeredMs: 1797000000000 + i, ...extra,
});

describe('the live party keeps working', () => {
  it('reads the stored party, answers, picture and host key', async () => {
    await store().set(`party:${ID}`, doc);
    await store().set(`partyans:${ID}:g00000`, (({ parent: _, ...a }) => a)(ans(0)));
    await store().set(`partyans:${ID}:g00001`, ans(1));
    await store().set(`partyans:${ID}:g00002`, ans(2, { siblings: [{ name: 'Sib', food: 'Pasta' }] }));
    await store().set(`partyans:${ID}:g00003`, ans(3, { note: 'No gluten' }));
    await store().set(`partyans:${ID}:g00004`, ans(4, { note: 'Late' }));
    await store().set(`partyans:${ID}:g00005`, ans(5));
    await store().setBytes(`partyimg:${ID}`, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));

    const p = (await getParty(ID, '2026-12-20T10:00'))!;
    expect(p.guests).toHaveLength(11);
    expect(counts(p)).toMatchObject({ yes: 6, no: 0, pending: 5 });
    expect(foodTotals(p).find((f) => f.food === 'Pizza')?.n).toBe(6);
    expect(p.updates?.[0].text).toBe('Grip socks needed');
    expect(hostKeyMatches(p, HOST_KEY)).toBe(true);
    expect(hostKeyMatches(p, 'someone-else')).toBe(false);
    expect((await partyImage(p, 'ImG0001'))?.type).toBe('image/jpeg');
    const ics = partyIcs(p, 'https://example.test/ca/party/x', partyTitle(p, 'ca'), '2026-12-20T10:00:00Z');
    expect(ics).toContain('DTSTART;TZID=Europe/Madrid:20270115T173000');
    expect(ics).toContain('DTEND;TZID=Europe/Madrid:20270115T200000');
  });

  it('a family can still answer and change its answer', async () => {
    const p = (await getParty(ID, '2026-12-21T10:00'))!;
    await answer(p, 'g00006', null, { status: 'no' }, '2026-12-21T10:00');
    await answer(p, 'g00000', null, { status: 'yes', food: 'Pasta', adults: 2 }, '2026-12-21T10:01');
    const q = (await getParty(ID, '2026-12-21T10:05'))!;
    expect(counts(q)).toMatchObject({ yes: 6, no: 1, pending: 4 });
    expect(q.guests.find((g) => g.id === 'g00000')?.food).toBe('Pasta');
  });

  it('is kept until 14 days after the party (config), not deleted before', async () => {
    expect(await purgePartyIfExpired(ID, '2027-01-29T23:59')).toBe(false);
    expect(await getParty(ID, '2027-01-16T10:00')).not.toBeNull();
    expect(await purgePartyIfExpired(ID, '2027-01-30T00:01')).toBe(true);
  });
});
