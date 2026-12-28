import { describe, expect, it } from 'vitest';
import { isExpired } from '../../lib/filters';
import type { Item } from '../../lib/types';

/** Most town hall events give no end time: they stayed on the map for months after they happened. */
describe('an event without an end time', () => {
  const ev = { type: 'event', start: '2027-01-05T17:30' } as Item;
  it('is over when its day is over', () => {
    expect(isExpired(ev, '2027-01-05T20:00')).toBe(false);
    expect(isExpired(ev, '2027-01-06T00:00')).toBe(true);
  });
  it('with an end time, at that time', () => expect(isExpired({ ...ev, end: '2027-01-05T19:00' }, '2027-01-05T19:01')).toBe(true));
});
