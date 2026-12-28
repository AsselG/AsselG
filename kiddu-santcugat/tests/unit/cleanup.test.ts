import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

// The store is chosen on first use, so point it at a throwaway folder before anything touches it.
const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-cleanup-'));
process.env.KIDDU_STORE_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const { store } = await import('../../lib/store');
const { answer, ask, createHostedParty, setPartyImage } = await import('../../lib/party');
const { createPlan } = await import('../../lib/social');
const { purgeExpired } = await import('../../lib/cleanup');

/**
 * The pages promise "deleted N days after the event" (config: parties.delete_days_after_party,
 * plans.delete_days_after_plan). Before this, deletion only happened when someone opened the page,
 * so an event nobody revisited kept children's names, food notes and pictures forever.
 */
describe('purgeExpired', () => {
  const NOW = '2026-11-11T10:00';
  const party = (start: string) => ({ honoree: 'Laia', age: 7, start, venue: 'Salting Rubí', menu: ['Pizza'] });
  const plan = (start: string) => ({ title: 'Park', audience: 'link' as const, invited: [], start, note: '', organiserName: 'Marta' });

  it('deletes expired events with every answer, question and picture, and keeps live ones', async () => {
    const old = (await createHostedParty(party('2026-10-01T17:00'), ['Pau'], '2026-09-20T10:00'))!.party;
    const live = (await createHostedParty(party('2026-12-01T17:00'), ['Ona'], NOW))!.party;
    await answer(old, old.guests[0].id, null, { status: 'yes', food: 'Pizza' }, '2026-09-21T10:00');
    await ask(old, 'Parking?', 'Anna', '2026-09-21T10:00');
    await setPartyImage(old, new Uint8Array([1, 2, 3]), 'image/png');
    await answer(live, live.guests[0].id, null, { status: 'yes', food: 'Pizza' }, NOW);
    const oldPlan = await createPlan(plan('2026-10-20T11:00'), '2026-10-01T10:00');
    const livePlan = await createPlan(plan('2026-11-14T11:00'), NOW);
    await store().set('partyans:ghostparty01:x', { child: 'Leo' }); // answer left behind by an interrupted delete
    await store().set('partynew:2026-09-20', 1);

    const r = await purgeExpired(NOW);

    expect(r).toMatchObject({ parties: 1, plans: 1, orphans: 1 });
    const keys = [...await store().list('')].sort();
    expect(keys.filter((k) => k.includes(old.id))).toEqual([]);
    expect(await store().getBytes(`partyimg:${old.id}`)).toBeNull();
    expect(keys.filter((k) => k.includes(oldPlan.id))).toEqual([]); // the plan and its answers
    expect(keys.some((k) => k.startsWith(`rsvp:${livePlan.id}:`))).toBe(true);
    expect(keys).not.toContain('partyans:ghostparty01:x');
    expect(keys).not.toContain('partynew:2026-09-20');
    expect(keys).toContain(`party:${live.id}`);
    expect(keys.some((k) => k.startsWith(`partyans:${live.id}:`))).toBe(true);
    expect(keys).toContain(`plan:${livePlan.id}`);
  });

  it('does nothing when nothing has expired', async () => {
    expect(await purgeExpired(NOW)).toEqual({ parties: 0, plans: 0, orphans: 0, counters: 0 });
  });

  it('a picture left behind without its event is deleted', async () => {
    await store().setBytes('partyimg:ghostparty02', new Uint8Array([1]));
    expect(await purgeExpired(NOW)).toMatchObject({ orphans: 1 });
    expect(await store().getBytes('partyimg:ghostparty02')).toBeNull();
  });

  it('a run that is out of time goes on from there next time, until everything was looked at', async () => {
    const old: { id: string }[] = [];
    for (let i = 0; i < 4; i++) old.push((await createHostedParty(party('2026-10-01T17:00'), ['Pau'], '2026-09-20T10:00'))!.party);
    const oldPlan = await createPlan(plan('2026-10-20T11:00'), '2026-10-01T10:00');
    let runs = 0, r;
    do { r = await purgeExpired(NOW, 0); runs++; } while (r.stopped && runs < 100); // no time at all: one key per run
    expect(runs).toBeGreaterThan(4);
    expect(runs).toBeLessThan(100);
    const keys = await store().list('');
    expect(keys.filter((k) => [...old, oldPlan].some((x) => k.includes(x.id)))).toEqual([]);
    expect(keys).not.toContain('cleanup:next');
  });
});
