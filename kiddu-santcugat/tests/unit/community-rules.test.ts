import { describe, expect, it } from 'vitest';
import type { Group } from '../../lib/contexts/community/domain/class-group';
import { friendsFull, mayRequest, type Profile } from '../../lib/contexts/community/domain/family';
import { audienceFor, startOnEventDay } from '../../lib/contexts/community/domain/plan';

const family = (id: string, more: Partial<Profile> = {}): Profile => ({ id, secret: 's', firstName: 'Anna', kidAges: [], interests: [], languages: [], inviteToken: 'i', recoveryToken: 'r', groupIds: [], friendIds: [], requestIds: [], casals: [], shareCasals: false, createdAt: '', ...more });
const group = (...ids: string[]): Group => ({ id: 'g', name: '1r A', inviteToken: 't', createdAt: '', members: ids.map((id) => ({ id, joinedAt: '' })) });

describe('who a new plan is for', () => {
  it('a class playdate stays with the class, whatever else was sent', () => {
    expect(audienceFor(family('a', { friendIds: ['b'] }), group('a'), 'friends', ['b'])).toEqual({ audience: 'group', invited: [], groupId: 'g' });
  });
  it('a family outside the class cannot make a plan for it', () => {
    expect(audienceFor(family('a'), group('b'), '', [])).toEqual({ audience: 'link', invited: [], groupId: undefined });
  });
  it('only connected families can be invited', () => {
    expect(audienceFor(family('a', { friendIds: ['b'] }), null, 'friends', ['b', 'stranger'])).toEqual({ audience: 'friends', invited: ['b'], groupId: undefined });
  });
  it('without a profile it is the private link', () => {
    expect(audienceFor(null, group('a'), 'friends', ['b']).audience).toBe('link');
  });
});

describe('when a plan for an event starts', () => {
  const days = ['2027-01-20', '2027-01-21'];
  it('on a day of the event, at the chosen time', () => expect(startOnEventDay(days, '11:00', '2027-01-21', '16:30')).toBe('2027-01-21T16:30'));
  it('never on another day, or at a time that does not exist', () => {
    expect(startOnEventDay(days, '11:00', '2027-01-22', '16:30')).toBe('2027-01-20T11:00');
    expect(startOnEventDay(days, '11:00', '2027-01-21', '25:00')).toBe('2027-01-20T11:00');
  });
});

describe('connections', () => {
  it('a request needs a shared class, and is not for yourself or a friend', () => {
    const a = family('a', { groupIds: ['g'] });
    expect(mayRequest(a, family('b', { groupIds: ['g'] }))).toBe(true);
    expect(mayRequest(a, family('b', { groupIds: ['h'] }))).toBe(false);
    expect(mayRequest(a, a)).toBe(false);
    expect(mayRequest({ ...a, friendIds: ['b'] }, family('b', { groupIds: ['g'] }))).toBe(false);
  });
  it('the limit counts for both families, but not between friends', () => {
    const full = family('a', { friendIds: ['x', 'y'] });
    expect([friendsFull(full, family('b'), 2), friendsFull(family('b'), full, 2)]).toEqual([true, true]);
    expect(friendsFull(family('a', { friendIds: ['b'] }), family('b', { friendIds: ['a'] }), 1)).toBe(false);
  });
});
