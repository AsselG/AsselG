import { expect, it } from 'vitest';
import { adminCookieFor } from '../../lib/admin';

/** Review 2026-12-22, finding 9: an accented key of the right length crashed, which told its length. */
it('a wrong key is refused whatever its characters', () => {
  process.env.KIDDU_ADMIN_KEY = 'abcd';
  expect(adminCookieFor('abcé')).toBeNull();
  expect(adminCookieFor('abc')).toBeNull();
  expect(adminCookieFor('abcd')).toMatch(/^[0-9a-f]{64}$/);
});
