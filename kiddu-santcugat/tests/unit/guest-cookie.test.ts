import { afterEach, describe, expect, it } from 'vitest';

const { claimedGuestId, guestCookieValue, verifiedGuestId } = await import('../../lib/guest-cookie');
const before = process.env.KIDDU_ADMIN_KEY;
afterEach(() => { process.env.KIDDU_ADMIN_KEY = before; });

describe('the party answer cookie', () => {
  it('proves which child this phone answered for; a bare or copied guest id proves nothing', () => {
    process.env.KIDDU_ADMIN_KEY = 'unit-test-key';
    const v = guestCookieValue('PaRtY000001', 'g00003');
    expect(verifiedGuestId('PaRtY000001', v)).toBe('g00003');
    expect(verifiedGuestId('PaRtY000001', 'g00003')).toBeUndefined();                 // the id shown in the child list
    expect(verifiedGuestId('PaRtY000001', v.replace('g00003', 'g00004'))).toBeUndefined(); // signature of another child
    expect(verifiedGuestId('OtHeRpArTy1', v)).toBeUndefined();                         // signature from another party
    expect(verifiedGuestId('PaRtY000001', `${v}x`)).toBeUndefined();
    expect(verifiedGuestId('PaRtY000001', undefined)).toBeUndefined();
    expect(claimedGuestId(v)).toBe('g00003');
    expect(claimedGuestId('g00003')).toBe('g00003');                                   // cookies set before signing
  });
  it('fills nothing back when the server has no key', () => {
    process.env.KIDDU_ADMIN_KEY = '';
    expect(verifiedGuestId('PaRtY000001', guestCookieValue('PaRtY000001', 'g00003'))).toBeUndefined();
  });
  it('a changed key only forgets the pre-fill', () => {
    process.env.KIDDU_ADMIN_KEY = 'old';
    const v = guestCookieValue('PaRtY000001', 'g00003');
    process.env.KIDDU_ADMIN_KEY = 'new';
    expect(verifiedGuestId('PaRtY000001', v)).toBeUndefined();
  });
});
