import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-legacy-'));
process.env.KIDDU_STORE_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => vi.restoreAllMocks());

const { store } = await import('../../lib/store');
const { addRsvp, createPlan, createProfile, deleteFamily, getPlan, groupById, joinGroup, leaveGroup, saveProfile } = await import('../../lib/social');

const NOW = '2026-11-11T10:00';
const family = async (firstName: string, gid?: string) => {
  const p = await createProfile({ firstName, kidAges: [6], interests: [], languages: ['ca'] }, NOW);
  if (gid) { p.groupIds.push(gid); await saveProfile(p); }
  return p;
};
/** A class and a playdate as they were stored before 19 Dec 2026: members and answers inside the document. */
async function old() {
  const n = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  const gid = `OldGroup${n}`, pid = `OldPlan000${n}`;
  const anna = await family('Anna', gid), pau = await family('Pau', gid);
  await store().set(`group:${gid}`, { id: gid, name: '1r A', inviteToken: 'tok', createdAt: NOW, members: [anna, pau].map((f) => ({ id: f.id, joinedAt: NOW })) });
  await store().set(`plan:${pid}`, {
    id: pid, organiserToken: 'o', organiserName: 'Anna', organiserProfileId: anna.id, title: 'Park', groupId: gid, audience: 'group', invited: [],
    start: '2026-11-14T11:00', note: '', createdAt: NOW, cancelled: false,
    rsvps: [{ id: 'r1', firstName: 'Anna', status: 'going', profileId: anna.id, at: NOW }, { id: 'r2', firstName: 'Pau', status: 'going', profileId: pau.id, at: NOW }, { id: 'r3', firstName: 'Zoe', status: 'maybe', at: NOW }],
  });
  return { gid, pid, anna, pau };
}
const names = async (pid: string) => (await getPlan(pid, NOW))!.rsvps.map((r) => r.firstName);

/** Independent review 2026-12-20, finding 3. */
describe('classes and playdates stored before 19 Dec 2026', () => {
  it('still have their members and answers, in order, and can grow', async () => {
    const { gid, pid } = await old();
    expect((await groupById(gid))!.members).toHaveLength(2);
    expect(await names(pid)).toEqual(['Anna', 'Pau', 'Zoe']);
    const ona = await family('Ona');
    await joinGroup((await groupById(gid))!, ona, NOW);
    await addRsvp((await getPlan(pid, NOW))!, 'Ona', 'going', ona.id, NOW);
    expect((await groupById(gid))!.members).toHaveLength(3);
    expect(await names(pid)).toEqual(['Anna', 'Pau', 'Zoe', 'Ona']);
  });
  it('an answer given since then wins over the old one', async () => {
    const { pid, pau } = await old();
    await store().set(`rsvp:${pid}:f-${pau.id}`, { id: 'new', firstName: 'Pau', status: 'no', profileId: pau.id, at: NOW, since: Date.now() });
    expect((await getPlan(pid, NOW))!.rsvps.filter((r) => r.firstName === 'Pau').map((r) => r.status)).toEqual(['no']);
  });
  it('a family that left the class, or was deleted, does not come back', async () => {
    const a = await old();
    a.pau.groupIds = []; await saveProfile(a.pau); // left while the old members were invisible
    expect((await groupById(a.gid))!.members.map((m) => m.id)).toEqual([a.anna.id]);
    expect(await names(a.pid)).toEqual(['Anna', 'Zoe']);
    const b = await old();
    await deleteFamily(b.pau);
    expect((await groupById(b.gid))!.members.map((m) => m.id)).toEqual([b.anna.id]);
    expect(await names(b.pid)).toEqual(['Anna', 'Zoe']);
  });
  it('the organiser leaving the class keeps the other answers', async () => {
    const { gid, pid, anna } = await old();
    await leaveGroup((await groupById(gid))!, anna);
    expect(await names(pid)).toEqual(['Pau', 'Zoe']);
  });
});

/** The fix in ece448d came without a test of its own. */
it('answers saved in the same millisecond keep their order', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1800000000000);
  const plan = await createPlan({ title: 'Park', audience: 'link', invited: [], start: '2026-11-14T11:00', note: '', organiserName: 'Marta' }, NOW);
  const order = ['Zoe', 'Anna', 'Pau', 'Leo', 'Ona', 'Biel'];
  for (const n of order) await addRsvp((await getPlan(plan.id, NOW))!, n, 'going', undefined, NOW);
  expect((await getPlan(plan.id, NOW))!.rsvps.map((r) => r.firstName)).toEqual(['Marta', ...order]);
});
