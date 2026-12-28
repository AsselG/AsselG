import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { mergeAnswer } from '../../lib/party-logic';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-guest-'));
process.env.KIDDU_STORE_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const { answeredLast, guestCookieValue } = await import('../../lib/party-host');

/** Independent review 2026-12-20, finding 1: a guest id is public, so it must not prove "this is my answer". */
describe('the "this phone answered last" cookie', () => {
  const P = 'PartyAAAA1234', pau = { id: 'gPau0001', answeredMs: 1000 };
  it('before anyone answered there is no secret, so nobody is recognised', async () => {
    expect((await answeredLast(P, `gPau0001.${'x'.repeat(43)}`))(pau)).toBe(false);
  });
  it('is recognised only with the server signature', async () => {
    const v = await guestCookieValue(P, pau);
    expect((await answeredLast(P, v))(pau)).toBe(true);
    expect((await answeredLast(P, 'gPau0001'))(pau)).toBe(false);                                  // the plain id from the child list
    expect((await answeredLast(P, v))({ ...pau, id: 'gLeo0002' })).toBe(false);                     // another child
    expect((await answeredLast(P, v.replace('gPau0001', 'gLeo0002')))({ ...pau, id: 'gLeo0002' })).toBe(false);
    expect((await answeredLast('PartyBBBB1234', v))(pau)).toBe(false);                              // another party
    expect((await answeredLast(P, undefined))(pau)).toBe(false);
  });
  it('stops counting when another phone answers, or the host removes the answer', async () => {
    const v = await answeredLast(P, await guestCookieValue(P, pau));
    expect(v({ ...pau, answeredMs: 2000 })).toBe(false);
    expect(v({ ...pau, answeredMs: undefined })).toBe(false);
  });
});

describe('mergeAnswer', () => {
  const yes = { status: 'yes' as const }, earlier = { parent: 'Marta', note: 'No nuts' };
  it('adds notes and never replaces them', () => {
    expect(mergeAnswer(yes, earlier, false, false)).toMatchObject({ value: { note: 'No nuts' } });
    expect(mergeAnswer({ ...yes, note: 'Gluten free' }, earlier, true, false)).toMatchObject({ value: { note: 'No nuts · Gluten free' } });
    expect(mergeAnswer(yes, undefined, false, false)).toMatchObject({ value: { note: undefined, parent: undefined }, note: null });
  });
  it('removes them only for the phone that answered last', () => {
    expect(mergeAnswer(yes, earlier, true, true)).toMatchObject({ value: { note: undefined, parent: 'Marta' }, note: 'removed' });
    expect(mergeAnswer(yes, earlier, false, true)).toMatchObject({ value: { note: 'No nuts', parent: undefined }, note: 'kept' });
  });
});
