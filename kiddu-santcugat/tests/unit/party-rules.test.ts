import { describe, expect, it } from 'vitest';
import { childFor, mergeAnswer, recordAnswer } from '../../lib/contexts/party/domain/answer';
import { claimedChild, proofFor, provedBy, readProof } from '../../lib/contexts/party/domain/guest-proof';
import { MAX_GUESTS, partyExpired, pendingGuest, withAnswers, withDetails, withInvited, type Guest, type HostSide } from '../../lib/contexts/party/domain/party';
import { replyForm } from '../../lib/contexts/party/domain/reply-form';
import { guestUseCases } from '../../lib/contexts/party/application/answering';
import type { PartyPorts } from '../../lib/contexts/party/ports';

/** The party rules on their own: no store, no cookies, no clock. */
const host = (more: Partial<HostSide> = {}): HostSide => ({ id: 'party0001', honoree: 'Laia', start: '2027-01-15T17:30', venue: 'Park', menu: ['Pizza'], createdAt: '', invited: [{ id: 'g1', child: 'Pau' }, { id: 'g2', child: 'Ona' }], ...more });
const said = (id: string, child: string, more: Partial<Guest> = {}): Guest => ({ ...pendingGuest({ id, child }), status: 'yes', food: 'Pizza', answeredMs: 1000, ...more });

describe('the guest list', () => {
  it("keeps the host's order and names, then the children families added", () => {
    const p = withAnswers(host(), [said('x9', 'Nil', { addedByGuest: true }), said('g2', 'Ona old name')]);
    expect(p.guests.map((g) => [g.child, g.status])).toEqual([['Pau', 'pending'], ['Ona', 'yes'], ['Nil', 'yes']]);
  });
  it('forgets the answer of a child the host took off the list', () => {
    expect(withAnswers(host(), [said('gone', 'Leo')]).guests.map((g) => g.child)).toEqual(['Pau', 'Ona']);
  });
  it('skips a name that is there already, also one a family added', () => {
    const h = withInvited(host(), [{ id: 'a', child: 'PAU' }, { id: 'b', child: 'nil' }, { id: 'c', child: 'Leo' }, { id: 'd', child: 'leo' }], ['Nil']);
    expect(h.invited.map((g) => g.child)).toEqual(['Pau', 'Ona', 'Leo']);
  });
  it('stops at the limit, children added by families included', () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ id: `n${i}`, child: `Nen ${i}` }));
    expect(withInvited(host(), many, ['Nil']).invited).toHaveLength(MAX_GUESTS - 1);
  });
  it('is kept the promised number of days, not one less', () => {
    expect(partyExpired(host(), '2027-01-29T23:59', 14)).toBe(false);
    expect(partyExpired(host(), '2027-01-30T00:00', 14)).toBe(true);
    expect(partyExpired({ start: 'unreadable' }, '2027-01-30T00:00', 14), 'never deletes what it cannot read').toBe(false);
  });
});

describe('which child an answer is for', () => {
  const p = withAnswers(host(), []), never = () => { throw new Error('no new child expected'); };
  it('the same name is the same child, however it is written', () => expect(childFor(p, null, 'PAU', never)?.id).toBe('g1'));
  it('a new name becomes a new child, marked as added by a family', () => expect(childFor(p, null, 'Nil', () => 'new1')).toMatchObject({ id: 'new1', child: 'Nil', addedByGuest: true }));
  it('an unknown child, or a full list, is nobody', () => {
    expect(childFor(p, 'zz', null, never)).toBeNull();
    expect(childFor({ guests: Array.from({ length: MAX_GUESTS }, (_, i) => said(`g${i}`, `Nen ${i}`)) }, null, 'Nil', never)).toBeNull();
  });
  it('a later answer always has a later moment, even when the clock went back', () => {
    expect(recordAnswer(said('g1', 'Pau', { answeredMs: 5000 }), p.guests[0], { status: 'no' }, '', 10).answeredMs).toBe(5001);
  });
});

describe('a second tap on Send', () => {
  const sent = { own: false, sameChild: true, clearNote: false, seenSiblings: [] }, earlier = said('g1', 'Pau', { parent: 'Marta', answeredMs: 1_000_000 });
  const parent = (ms: number) => { const m = mergeAnswer({ status: 'yes', food: 'Pizza' }, earlier, sent, 100, ms); return m !== 'many' && m.value.parent; };
  it('keeps the name for some seconds, and not after that', () => {
    expect(parent(1_014_999)).toBe('Marta');
    expect(parent(1_015_000)).toBeUndefined();
  });
});

describe('what the answer form may show', () => {
  const secretive = said('g1', 'Pau', { note: 'Nut allergy', parent: 'Marta', adults: 2, siblings: [{ name: 'Ona', food: 'Pizza' }] }), p = withAnswers(host({ changes: [{ what: 'place', at: '', ms: 2000 }] }), [secretive]);
  it('never the note, the parent or the adults, not even to the phone that answered last', () => {
    const f = replyForm(p, undefined, 'g1', () => true);
    expect(f.own).toBe(true);
    expect(f.shown).toEqual({ id: 'g1', status: 'yes', food: 'Pizza', siblings: [{ name: 'Ona', food: 'Pizza' }] });
    expect(JSON.stringify(f)).not.toMatch(/Nut|Marta|adults/);
  });
  it('tells what changed since this phone answered, whichever child the address names', () => {
    expect(replyForm(p, 'g2', 'g1', () => false)).toMatchObject({ child: { id: 'g2' }, shown: undefined, own: false, changed: ['place'] });
    expect(replyForm(p, 'g1', undefined, () => false).changed).toEqual([]);
  });
  it('only the last 20 changes are kept, and the newest is one of them', () => {
    let h = host();
    for (let i = 1; i <= 25; i++) h = withDetails(h, { honoree: 'Laia', start: h.start, venue: `Park ${i}`, menu: [] }, 'now', i);
    expect(h.changes?.map((c) => c.ms)).toEqual(Array.from({ length: 20 }, (_, i) => i + 6));
  });
  it('a changed detail is remembered with its moment', () => {
    expect(withDetails(host(), { honoree: 'Laia', start: '2027-01-16T17:30', venue: 'Park', menu: [] }, 'now', 7).changes).toEqual([{ what: 'date', at: 'now', ms: 7 }]);
  });
});

describe('the proof on a phone', () => {
  const pau = { id: 'g1', answeredMs: 1000 }, proof = readProof(proofFor('secret', 'party0001', pau))!;
  it('counts for that answer, that child, that party and that secret only', () => {
    expect(provedBy('secret', 'party0001', proof, pau)).toBe(true);
    expect(provedBy('secret', 'party0001', proof, { ...pau, answeredMs: 1001 })).toBe(false);
    expect(provedBy('secret', 'party0001', proof, { ...pau, id: 'g2' })).toBe(false);
    expect(provedBy('secret', 'party0002', proof, pau)).toBe(false);
    expect(provedBy('other', 'party0001', proof, pau)).toBe(false);
  });
  it('a plain child id proves nothing, it only names a child', () => {
    expect(readProof('g1')).toBeNull();
    expect(claimedChild('g1')).toBe('g1');
  });
});

/** The use case with a store in memory: another store only has to answer these questions. */
it('a family answers without any key-value store behind it', async () => {
  const kept = new Map<string, Guest>(), none = async () => { throw new Error('not needed'); };
  const ports: PartyPorts = {
    answers: { all: async () => [...kept.values()], remove: none, change: async (_p, id, change) => { const g = change(kept.get(id)); if (g) kept.set(id, g); return g; } },
    parties: { byId: none, ids: none, save: none, change: none, remove: none, countNew: none }, questions: { all: none, count: none, byId: none, save: none, remove: none }, pictures: { save: none, of: none, remove: none },
    guestSecret: { read: async () => 'secret', readOrMake: async () => 'secret' }, newToken: () => 'new1', ms: () => 1000, rules: () => ({ deleteAfterDays: 14, maxNewPerDay: 1, maxNotesPerChild: 100 }),
  };
  const form = { guest: 'g1', newChild: '', answer: { status: 'yes' as const, food: 'Pizza', note: 'Nuts' }, clearNote: false, seenFor: '', seenSiblings: [] };
  const { reply } = guestUseCases(ports), p = withAnswers(host(), []);
  const r = await reply(p, form, '2027-01-02T10:00');
  expect(r).toMatchObject({ kind: 'sent', status: 'yes', note: null });
  expect(kept.get('g1')).toMatchObject({ child: 'Pau', note: 'Nuts', answeredMs: 1000 });
  expect(await reply(p, { ...form, answer: { status: 'yes', food: 'Sushi' } }, '')).toEqual({ kind: 'refused', why: 'food', childId: 'g1' });
  expect(await reply(p, { ...form, guest: 'new', newChild: 'x1' }, '')).toEqual({ kind: 'refused', why: 'name' });
  expect(kept.size).toBe(1);
});
