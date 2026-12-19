import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-social-'));
process.env.KIDDU_STORE_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const { addRsvp, createGroup, createPlan, createProfile, deleteFamily, getPlan, groupById, joinGroup, leaveGroup, profileById } = await import('../../lib/social');

const NOW = '2026-11-11T10:00';
const family = (firstName: string) => createProfile({ firstName, kidAges: [6], interests: [], languages: ['ca'] }, NOW);

/**
 * A class link posted in a WhatsApp group: several parents tap it in the same second.
 * Each request loaded the class before the others saved, then saved the whole class back,
 * so all but one new member were lost. Same for answers to a playdate.
 */
describe('parents acting at the same moment', () => {
  it('every parent who joins a class at once stays a member', async () => {
    const g = await createGroup('1r B', NOW);
    const families = await Promise.all(['Anna', 'Pau', 'Ona', 'Leo', 'Nil'].map(family));
    const seen = await Promise.all(families.map(() => groupById(g.id))); // each request loaded the class first
    await Promise.all(families.map((f, i) => joinGroup(seen[i]!, f, NOW)));
    expect((await groupById(g.id))!.members.map((m) => m.id).sort()).toEqual(families.map((f) => f.id).sort());
  });

  it('every answer to a playdate given at once is kept, and answering again updates it', async () => {
    const plan = await createPlan({ title: 'Park', audience: 'link', invited: [], start: '2026-11-14T11:00', note: '', organiserName: 'Marta' }, NOW);
    const names = ['Anna', 'Pau', 'Ona', 'Leo'];
    const seen = await Promise.all(names.map(() => getPlan(plan.id, NOW)));
    await Promise.all(names.map((n, i) => addRsvp(seen[i]!, n, 'going', undefined, NOW)));
    let now = (await getPlan(plan.id, NOW))!;
    expect(now.rsvps.map((r) => r.firstName).sort()).toEqual(['Anna', 'Leo', 'Marta', 'Ona', 'Pau']);
    expect(now.rsvps[0].firstName).toBe('Marta'); // organiser stays first

    await addRsvp(now, 'anna', 'no', undefined, NOW);
    now = (await getPlan(plan.id, NOW))!;
    expect(now.rsvps).toHaveLength(5);
    expect(now.rsvps.find((r) => r.firstName.toLowerCase() === 'anna')!.status).toBe('no');
  });

  it('leaving a class or deleting the family removes its membership and answers', async () => {
    const g = await createGroup('2n A', NOW);
    const [a, b] = await Promise.all([family('Iris'), family('Joan')]);
    await joinGroup((await groupById(g.id))!, a, NOW);
    await joinGroup((await groupById(g.id))!, b, NOW);
    const plan = await createPlan({ title: 'Library', audience: 'group', groupId: g.id, invited: [], start: '2026-11-14T11:00', note: '', organiserName: 'Iris', organiserProfileId: a.id }, NOW);
    await addRsvp((await getPlan(plan.id, NOW))!, 'Joan', 'going', b.id, NOW);

    await leaveGroup((await groupById(g.id))!, (await profileById(b.id))!);
    expect((await groupById(g.id))!.members.map((m) => m.id)).toEqual([a.id]);
    expect((await getPlan(plan.id, NOW))!.rsvps.map((r) => r.firstName)).toEqual(['Iris']);

    await deleteFamily((await profileById(a.id))!);
    expect((await groupById(g.id))!.members).toEqual([]);
    expect(await getPlan(plan.id, NOW)).toBeNull(); // the plans it organised go with it
  });
});
