import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-may-'));
process.env.KIDDU_STORE_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const { store } = await import('../../lib/store');
const P = await import('../../lib/party'), S = await import('../../lib/social');
const NOW = '2027-01-02T10:00', details = { honoree: 'Laia', start: '2099-01-15T17:30', venue: 'Park', menu: [] };

describe('parties', () => {
  it('a child the host takes off the list leaves no answer behind', async () => {
    const { party } = (await P.createHostedParty(details, ['Pau', 'Ona'], NOW))!, [pau] = party.guests;
    await P.answer(party, pau.id, null, { status: 'yes', note: 'Nut allergy' }, NOW);
    await P.removeGuest(party, pau.id);
    expect((await P.getParty(party.id, NOW))!.guests.map((g) => g.child)).toEqual(['Ona']);
    expect(await store().list(`partyans:${party.id}:`)).toEqual([]);
  });
  it('the address of an earlier picture stops working', async () => {
    const { party } = (await P.createHostedParty(details, [], NOW))!, now = async () => (await P.getParty(party.id, NOW))!;
    await P.setPartyImage(party, new Uint8Array([1]), 'image/png');
    const old = (await now()).image!.id;
    await P.setPartyImage(party, new Uint8Array([2]), 'image/png');
    expect(await P.partyImage(await now(), old)).toBeNull();
    expect((await P.partyImage(await now(), (await now()).image!.id))?.bytes).toEqual(new Uint8Array([2]));
  });
  it('at most 60 children can be invited, by a parent or an editor', async () => {
    const many = Array.from({ length: 70 }, (_, i) => `Nen ${i}`);
    expect((await P.createHostedParty(details, many, NOW))!.party.guests).toHaveLength(60);
    expect((await P.createParty(details, NOW, many)).guests).toHaveLength(60);
  });
});

it('a family cannot make itself a friend by accepting a request that was never sent', async () => {
  const make = (firstName: string) => S.createProfile({ firstName, kidAges: [], interests: [], languages: [] }, NOW);
  const anna = await make('Anna'), marc = await make('Marc');
  expect(await S.acceptRequest(anna, marc)).toBe('not-asked');
  expect((await S.profileById(marc.id))!.friendIds).toEqual([]);
});
