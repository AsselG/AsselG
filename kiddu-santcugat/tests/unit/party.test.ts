import { describe, expect, it } from 'vitest';
import { applyAnswer, changedSince, checkAnswer, counts, detailChanges, foodTotals, mapLink, parseMenu, partyExpired, partyIcs, partyTitle, publicQuestions, type Guest, type Party } from '../../lib/party-logic';
import { readDetails } from '../../lib/party-form';

const guest = (child: string, extra: Partial<Guest> = {}): Guest => ({ id: child.toLowerCase(), child, status: 'pending', siblings: [], adults: 0, ...extra });
const party = (extra: Partial<Party> = {}): Party => ({
  id: 'abcdefgh1234', honoree: 'Laia', age: 7, start: '2027-01-15T17:30', venue: 'Salting Rubí',
  menu: ['Pizza', 'Hot dog', 'Sandwich'], guests: [guest('Pau'), guest('Martina'), guest('Leo')], createdAt: '2026-11-11T10:00', ...extra,
});

describe('parseMenu', () => {
  it('splits on lines, commas and semicolons, trims and drops duplicates', () => {
    expect(parseMenu(' Pizza \nHot dog, Sandwich; pizza\n\n')).toEqual(['Pizza', 'Hot dog', 'Sandwich']);
  });
  it('caps the number and length of choices', () => {
    expect(parseMenu(Array.from({ length: 20 }, (_, i) => `Dish ${i}`).join('\n'))).toHaveLength(12);
    expect(parseMenu('x'.repeat(80))[0]).toHaveLength(40);
  });
});

describe('checkAnswer', () => {
  it('needs a food from the menu when coming', () => {
    expect(checkAnswer(party(), { status: 'yes' })).toEqual({ ok: false, error: 'food' });
    expect(checkAnswer(party(), { status: 'yes', food: 'Sushi' })).toEqual({ ok: false, error: 'food' });
    expect(checkAnswer(party(), { status: 'yes', food: 'Pizza' }).ok).toBe(true);
  });
  it('needs no food when not coming, and drops siblings', () => {
    const r = checkAnswer(party(), { status: 'no', siblings: [{ name: 'Ona', food: 'Pizza' }] });
    expect(r).toEqual({ ok: true, value: { status: 'no', parent: undefined, note: undefined, siblings: [], adults: 0 } });
  });
  it('rejects an unknown status', () => {
    expect(checkAnswer(party(), { status: 'maybe' as 'yes' })).toEqual({ ok: false, error: 'status' });
  });
  it('skips empty sibling rows but rejects half-filled ones', () => {
    const empty = { name: '', food: '' };
    const ok = checkAnswer(party(), { status: 'yes', food: 'Pizza', siblings: [{ name: 'Ona', food: 'Sandwich' }, empty, empty] });
    expect(ok.ok && ok.value.siblings).toEqual([{ name: 'Ona', food: 'Sandwich' }]);
    expect(checkAnswer(party(), { status: 'yes', food: 'Pizza', siblings: [{ name: 'Ona', food: '' }] })).toEqual({ ok: false, error: 'sibling' });
  });
  it('clamps adults to 0..4 and cuts the note to 300 characters', () => {
    const r = checkAnswer(party(), { status: 'yes', food: 'Pizza', adults: 9, note: 'n'.repeat(500) });
    expect(r.ok && r.value.adults).toBe(4);
    expect(r.ok && r.value.note).toHaveLength(300);
  });
});

describe('applyAnswer, counts and foodTotals', () => {
  it('a new answer replaces the old one completely', () => {
    const g1 = applyAnswer(guest('Pau'), { status: 'yes', food: 'Pizza', siblings: [{ name: 'Ona', food: 'Sandwich' }], adults: 1 }, 't1');
    const g2 = applyAnswer(g1, { status: 'no', siblings: [], adults: 0 }, 't2');
    expect(g2).toMatchObject({ status: 'no', food: undefined, siblings: [], adults: 0, answeredAt: 't2' });
  });
  it('counts invited children by answer and every child coming, siblings included', () => {
    const p = party({ guests: [
      guest('Pau', { status: 'yes', food: 'Pizza', adults: 1 }),
      guest('Martina', { status: 'yes', food: 'Hot dog', siblings: [{ name: 'Ona', food: 'Sandwich' }] }),
      guest('Leo', { status: 'no' }), guest('Biel'),
    ] });
    expect(counts(p)).toEqual({ yes: 2, no: 1, pending: 1, kids: 3, adults: 1 });
    expect(foodTotals(p)).toEqual([{ food: 'Pizza', n: 1 }, { food: 'Hot dog', n: 1 }, { food: 'Sandwich', n: 1 }]);
  });
  it('lists every menu food, zero included, and ignores children who are not coming', () => {
    const p = party({ guests: [guest('Leo', { status: 'no', food: 'Pizza' })] });
    expect(foodTotals(p).map((x) => x.n)).toEqual([0, 0, 0]);
  });
});

describe('partyExpired', () => {
  it('keeps the party until the configured number of days after it', () => {
    expect(partyExpired(party(), '2027-01-29T23:00', 14)).toBe(false);
    expect(partyExpired(party(), '2027-01-30T00:01', 14)).toBe(true);
  });
});

describe('partyIcs and links', () => {
  it('writes local Madrid times, 2 hours long without an end time', () => {
    const ics = partyIcs(party({ address: 'Carrer X, 1' }), 'https://x/ca/party/abc', "Laia's party", '2026-11-11T10:00:00.000Z');
    expect(ics).toContain('DTSTART;TZID=Europe/Madrid:20270115T173000');
    expect(ics).toContain('DTEND;TZID=Europe/Madrid:20270115T193000');
    expect(ics).toContain('LOCATION:Salting Rubí\\, Carrer X\\, 1');
    expect(ics).toContain('DTSTAMP:20261111T100000Z');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
  it('uses the end time when given', () => {
    expect(partyIcs(party({ end: '20:00' }), 'u', 't', '2026-11-11T10:00:00Z')).toContain('DTEND;TZID=Europe/Madrid:20270115T200000');
  });
  it('links a map search for the venue and builds the title from the age', () => {
    expect(mapLink(party())).toBe('https://www.google.com/maps/search/?api=1&query=Salting%20Rub%C3%AD');
    expect(partyTitle(party(), 'en')).toBe('Laia is turning 7!');
    expect(partyTitle(party({ age: undefined }), 'en')).toBe("Laia's birthday party");
  });
});

describe('events made by any parent (feature 19)', () => {
  it('needs no food when the party has no food choices', () => {
    expect(checkAnswer(party({ menu: [] }), { status: 'yes' })).toMatchObject({ ok: true, value: { food: undefined } });
    const r = checkAnswer(party({ menu: [] }), { status: 'yes', siblings: [{ name: 'Ona', food: '' }] });
    expect(r.ok && r.value.siblings).toEqual([{ name: 'Ona', food: '' }]);
  });
  it('records which details changed', () => {
    const before = party();
    expect(detailChanges(before, { ...before, start: '2027-01-15T18:00' }, 'n', 5).map((c) => c.what)).toEqual(['time']);
    expect(detailChanges(before, { ...before, start: '2027-01-16T17:30', venue: 'Parc' }, 'n', 5).map((c) => c.what)).toEqual(['date', 'place']);
    expect(detailChanges(before, { ...before, message: 'socks' }, 'n', 5)).toEqual([]);
  });
  it('tells a guest only about changes after their answer', () => {
    const p = party({ changes: [{ what: 'place', at: 'a', ms: 100 }, { what: 'time', at: 'b', ms: 300 }] });
    expect(changedSince(p, 200)).toEqual(['time']);
    expect(changedSince(p, 50)).toEqual(['time', 'place']);
    expect(changedSince(p, undefined)).toEqual([]);
  });
  it('shows only answered questions, oldest first', () => {
    const qs = [{ id: 'b', at: '2', text: 'B?', answer: 'b' }, { id: 'x', at: '0', text: 'X?' }, { id: 'a', at: '1', text: 'A?', answer: 'a' }];
    expect(publicQuestions(qs).map((q) => q.id)).toEqual(['a', 'b']);
  });
  it('lists every missing field and keeps the menu optional for parents', () => {
    const get = (v: Record<string, string>) => (k: string) => v[k] ?? '';
    expect(readDetails(get({ time: '17:30' }))).toEqual({ ok: false, missing: ['honoree', 'date', 'venue'] });
    expect(readDetails(get({ honoree: 'Laia', date: '2027-01-15', time: '17:30', venue: 'Salting Rubí' })).ok).toBe(true);
    expect(readDetails(get({ honoree: 'Laia', date: '2027-01-15', time: '17:30', venue: 'Salting Rubí' }), true)).toEqual({ ok: false, missing: ['menu'] });
  });
  it('puts host updates in the calendar entry and counts changes as its sequence', () => {
    const ics = partyIcs(party({ updates: [{ id: 'u', at: 'n', text: 'Bring grip socks' }], changes: [{ what: 'time', at: 'n', ms: 1 }] }), 'https://x/p', 't', '2026-11-11T10:00:00Z');
    expect(ics).toContain('DESCRIPTION:Bring grip socks\\n\\nhttps://x/p');
    expect(ics).toContain('SEQUENCE:1');
    expect(ics).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT1H');
  });
});
