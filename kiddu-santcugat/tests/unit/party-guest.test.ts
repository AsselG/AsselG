import { describe, expect, it } from 'vitest';
import { noteToStore } from '../../lib/party-logic';

process.env.KIDDU_ADMIN_KEY = 'unit-test-secret';
const { guestCookieValue, guestFromCookie } = await import('../../lib/party-host');

/** Independent review 2026-12-20, finding 1: a guest id is public, so it must not prove "this is my answer". */
describe('the "this phone answered" cookie', () => {
  it('is recognised only with the server signature', () => {
    const v = guestCookieValue('PartyAAAA1234', 'gPau0001');
    expect(guestFromCookie('PartyAAAA1234', v)).toBe('gPau0001');
    expect(guestFromCookie('PartyAAAA1234', 'gPau0001')).toBeNull();                 // the plain id from the child list
    expect(guestFromCookie('PartyAAAA1234', v.replace('gPau0001', 'gLeo0002'))).toBeNull(); // another child, same signature
    expect(guestFromCookie('PartyBBBB1234', v)).toBeNull();                          // another party
    expect(guestFromCookie('PartyAAAA1234', undefined)).toBeNull();
  });
  it('without any secret nobody is pre-filled', () => {
    const keep = process.env.KIDDU_ADMIN_KEY;
    delete process.env.KIDDU_ADMIN_KEY;
    expect(guestFromCookie('PartyAAAA1234', 'gPau0001.' + 'x'.repeat(43))).toBeNull();
    process.env.KIDDU_ADMIN_KEY = keep;
  });
});

describe('noteToStore', () => {
  it('keeps the earlier note when the field comes back empty', () => {
    expect(noteToStore('', false, 'No nuts')).toBe('No nuts');
    expect(noteToStore('  ', false, 'No nuts')).toBe('No nuts');
  });
  it('replaces it with a new note, and removes it only on request', () => {
    expect(noteToStore('Gluten free', false, 'No nuts')).toBe('Gluten free');
    expect(noteToStore('', true, 'No nuts')).toBe('');
    expect(noteToStore('', false, undefined)).toBe('');
  });
});

/** Review session's parallel fix (9594330): answering again from a second phone must not erase what the family wrote. */
describe('answering again keeps what the family wrote', () => {
  const party = { guests: [{ id: 'gPau0001', child: 'Pau', parent: 'Marta', note: 'No nuts' }] } as never;
  it('finds the existing child by id or by the same name typed as a new child', async () => {
    const { answerTarget } = await import('../../lib/party-logic');
    expect(answerTarget(party, 'gPau0001', null)?.id).toBe('gPau0001');
    expect(answerTarget(party, null, 'pau')?.id).toBe('gPau0001');
    expect(answerTarget(party, null, 'Leo')).toBeUndefined();
  });
  it('an empty parent name or note keeps the stored one', async () => {
    const { keepEarlier } = await import('../../lib/party-logic');
    const existing = { parent: 'Marta', note: 'No nuts' };
    expect(keepEarlier({ status: 'yes', parent: undefined, note: '' }, existing, false)).toMatchObject({ parent: 'Marta', note: 'No nuts' });
    expect(keepEarlier({ status: 'yes', parent: 'Jordi', note: 'Gluten free' }, existing, false)).toMatchObject({ parent: 'Jordi', note: 'Gluten free' });
    expect(keepEarlier({ status: 'yes', parent: undefined, note: '' }, existing, true)).toMatchObject({ parent: 'Marta', note: undefined });
    expect(keepEarlier({ status: 'no', parent: undefined, note: '' }, undefined, false)).toMatchObject({ parent: undefined, note: undefined });
  });
});
