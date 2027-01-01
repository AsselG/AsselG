import { describe, expect, it } from 'vitest';
import { casalsFor, offeredTurn, registration } from '../../lib/contexts/catalogue/domain/casal';
import { publishedItem } from '../../lib/contexts/catalogue/domain/visibility';
import { budgetRun, latestBySource, newRun, type SourceResult } from '../../lib/contexts/gathering/domain/run-report';
import { purgeInTurns, type PurgeStep } from '../../lib/contexts/shared/purge';
import type { Casal, Item } from '../../lib/types';

const casal = (id: string, more: Partial<Casal> = {}) => ({ id, status: 'published', ageMin: 3, ageMax: 6, turns: [{ start: '2027-06-28', end: '2027-07-02' }], registrationOpens: '2027-03-01', registrationDeadline: '2027-04-01', ...more }) as Casal;

describe('casals', () => {
  it('are found by age, both ends included, and by week', () => {
    const all = [casal('a'), casal('b', { ageMin: 6, ageMax: 12 }), casal('c', { turns: [] })];
    expect(casalsFor(all, { age: 6 }).map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(casalsFor(all, { age: 0 })).toEqual([]);
    expect(casalsFor(all, { week: '2027-06-28' }).map((c) => c.id)).toEqual(['a', 'b']);
  });
  it('only a week that a published casal offers can be chosen', () => {
    expect(offeredTurn([casal('a')], 'a', '2027-06-28')?.turn.end).toBe('2027-07-02');
    expect(offeredTurn([casal('a')], 'a', '2027-07-05')).toBeNull();
    expect(offeredTurn([casal('a', { status: 'draft' })], 'a', '2027-06-28')).toBeNull();
  });
  it('registration is open from its first to its last day', () => {
    expect(registration(casal('a'), '2027-02-27')).toEqual({ state: 'future', inDays: 2 });
    for (const day of ['2027-03-01', '2027-04-01']) expect(registration(casal('a'), day).state).toBe('open');
    expect(registration(casal('a'), '2027-04-02').state).toBe('closed');
  });
});

it('a draft is never found by its address', () => {
  const items = [{ id: 'a', status: 'draft' }, { id: 'b', status: 'published' }] as Item[];
  expect(publishedItem(items, 'a')).toBeUndefined();
  expect(publishedItem(items, 'b')?.id).toBe('b');
});

it("the dashboard shows each source's newest result, and this month's used-up budget", () => {
  const run = (startedAt: string, ids: string[], budgetReached = false) => ({ ...newRun('sant-cugat', startedAt, 'x'), budgetReached, sources: ids.map((id) => ({ id, error: startedAt }) as SourceResult) });
  const runs = [run('2027-01-02T06:00', ['feed']), run('2027-01-01T06:00', ['feed', 'map'], true), run('2026-12-31T06:00', ['map'], true)];
  expect(latestBySource(runs).map((s) => [s.id, s.at])).toEqual([['feed', '2027-01-02T06:00'], ['map', '2027-01-01T06:00']]);
  expect(budgetRun(runs, '2027-01-02T10:00')?.startedAt).toBe('2027-01-01T06:00');
  expect(budgetRun(runs, '2027-02-02T10:00')).toBeUndefined();
});

describe('the daily deletion', () => {
  it('goes on where it stopped, also in the middle of a later step, and looks at everything once', async () => {
    const data = ['a:1', 'a:2', 'b:1', 'b:2', 'b:3'], seen: string[] = [];
    let at: string | null = null;
    const steps: PurgeStep<'x' | 'y'>[] = [{ prefix: 'a:', count: 'x', purge: async (k) => { seen.push(k); return true; } }, { prefix: 'b:', count: 'y', purge: async (k) => { seen.push(k); return k === 'b:2'; } }];
    const store = { keys: async (p: string) => data.filter((k) => k.startsWith(p)).reverse(), cursor: { read: async () => at, save: async (k: string) => { at = k; }, clear: async () => { at = null; } } };
    let looked = 0;
    expect(await purgeInTurns(steps, store, () => ++looked === 3)).toEqual({ x: 2, y: 0, stopped: true });
    expect(at).toBe('b:1');
    expect(await purgeInTurns(steps, store, () => false)).toEqual({ x: 0, y: 1 });
    expect(seen).toEqual(data);
    expect(at).toBeNull();
  });
});
