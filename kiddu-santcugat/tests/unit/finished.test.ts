import { describe, expect, it } from 'vitest';
import { isExpired } from '../../lib/filters';
import { whenLabel } from '../../lib/format';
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

it('a public space says so on its card; other places without hours say the hours are not specified', () => {
  const place = { type: 'place' } as Item, now = '2026-12-28T10:00';
  expect(whenLabel({ ...place, publicSpace: true }, 'en', now)).toBe('Public space, open to everyone');
  expect(whenLabel(place, 'en', now)).toBe('Hours not specified');
});
