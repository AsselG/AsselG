import { expect, it } from 'vitest';
import { spread } from '../../lib/spread';

it('events in the same square get pins that can each be tapped', () => {
  const cards = Array.from({ length: 12 }, (_, i) => ({ id: `e${i}`, lat: 41.47342, lng: 2.08434 }));
  const at = [...spread([...cards, { id: 'other', lat: 41.48, lng: 2.09 }]).values()];
  expect(at[0]).toEqual([0, 0]);
  expect(at[12], 'alone in its place: exactly there').toEqual([0, 0]);
  for (let i = 0; i < 12; i++) for (let j = 0; j < i; j++) expect(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]), `${i}-${j}`).toBeGreaterThan(12);
});
