import { expect, it } from 'vitest';
import { atOnePoint, spread } from '../../lib/spread';

const square = Array.from({ length: 17 }, (_, i) => ({ id: `e${i}`, lat: 41.47342, lng: 2.08434 })), other = { id: 'other', lat: 41.48, lng: 2.09 };
it('zoomed in, events in the same square get pins that can each be tapped', () => {
  const at = [...spread([...square, other]).values()];
  expect(at[0]).toEqual([0, 0]);
  expect(at[17], 'alone in its place: exactly there').toEqual([0, 0]);
  for (let i = 0; i < 17; i++) for (let j = 0; j < i; j++) expect(Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]), `${i}-${j}`).toBeGreaterThan(12);
});
it('zoomed out they are one pin with a number, not pins a kilometre away (round 7, N4)', () => {
  expect(atOnePoint([...square, other]).map((g) => g.length)).toEqual([17, 1]);
});
