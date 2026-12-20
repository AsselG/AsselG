import { describe, expect, it } from 'vitest';
import { DICTS, tn } from '../../lib/i18n';

/**
 * "Live map · 1 things to do", "1 results", "1 children and 1 adults", "1 vénen":
 * a number followed by a word must agree with it. Texts with a count either have
 * _one/_other forms (picked by tn) or put the number after a label ("Children: 1").
 */
const COUNT = /\{(n|kids|adults|yes|no|pending)\}\s+\p{L}/u;
// English participles do not change with the number ("1 coming", "2 coming").
const AGREES_ANYWAY = new Set(['en.partyCounts', 'en.hostSummary']);

describe('counts agree with their noun', () => {
  for (const [lang, dict] of Object.entries(DICTS)) {
    it(`${lang}: every "{n} word" text has singular and plural forms`, () => {
      const bad = Object.entries(dict as Record<string, string>)
        .filter(([k, v]) => COUNT.test(v) && !/_(one|other)$/.test(k) && !AGREES_ANYWAY.has(`${lang}.${k}`))
        .map(([k, v]) => `${k}: ${v}`);
      expect(bad).toEqual([]);
    });
  }
  it('picks the singular for 1', () => {
    expect(tn('en', 'liveMap', 1)).toBe('Live map · 1 thing to do');
    expect(tn('en', 'liveMap', 3)).toBe('Live map · 3 things to do');
    expect(tn('ca', 'partyKids', 1)).toBe('1 nen en total');
  });
});
