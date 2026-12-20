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
