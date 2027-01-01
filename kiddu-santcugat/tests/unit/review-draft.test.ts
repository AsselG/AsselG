import { beforeEach, describe, expect, it } from 'vitest';
import { editorDecisions } from '../../lib/contexts/gathering/application/editor';
import { reviewDraft } from '../../lib/contexts/gathering/application/review-draft';
import { seenOf, type Draft } from '../../lib/contexts/gathering/domain/draft';
import type { DraftRepository, PublishedItems } from '../../lib/contexts/gathering/ports';
import type { Item } from '../../lib/types';

/** The review page's buttons, without a browser, a server or a store: the ports are two maps. */
const NOW = '2027-01-02T10:00', places = [{ id: 'bib', name: 'Biblioteca', aliases: [], address: 'C. Major 1', lat: 41.47, lng: 2.08 }];
let drafts: Map<string, Draft>, items: Map<string, Item>, beforeWrite: () => void;
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const draftPort: DraftRepository = {
  get: async (id) => (drafts.has(id) ? copy(drafts.get(id)!) : null), save: async (d) => { drafts.set(d.id, copy(d)); }, list: async () => [...drafts.values()],
  replace: async (id, next, was) => { beforeWrite(); if (JSON.stringify(drafts.get(id)) !== was || !next) return false; drafts.set(id, copy(next)); return true; },
};
const itemPort: PublishedItems = { list: async () => [...items.values()], change: async (put, remove = []) => { remove.forEach((id) => items.delete(id)); put.forEach((i) => items.set(i.id, i)); } };
const review = reviewDraft({ drafts: draftPort, decisions: editorDecisions({ drafts: draftPort, items: itemPort }), setting: () => ({ places, themes: ['fun', 'art'], areaName: 'Sant Cugat' }) });

const draft = (more: Partial<Draft> = {}, item: Partial<Draft['item']> = {}): Draft => copy({
  id: 'd', key: 'k', status: 'pending', evidence: { title: null, date: null, price: null, age: null, place: null }, issues: [], confidence: 1, model: 'feed', runId: 'r', createdAt: NOW, updatedAt: NOW,
  sources: [{ sourceId: 'a', url: 'u', excerpt: 'Contes', fetchedAt: NOW, facts: 'f' }],
  item: { id: 'd', type: 'event', status: 'draft', title: { ca: 'Contes' }, originalLanguage: 'ca', themes: ['fun'], indoor: true, lat: 41.5, lng: 2.1, town: 'Sant Cugat', placeName: 'Plaça', start: '2027-01-20T11:00', sourceUrl: 'u', lastChecked: '2027-01-01', ...item }, ...more,
} as Draft);
/** The page as it opens for this draft, with what the editor then types. */
const click = async (d: Draft, typed: Record<string, string>) => {
  drafts.set(d.id, d); const i = d.item, t = (v: unknown) => (v == null ? '' : String(v));
  const form: Record<string, string> = { action: 'publish', seen: seenOf(d), title: t(i.title.ca), start: t(i.start), end: t(i.end), placeName: t(i.placeName), address: t(i.address), town: t(i.town), lat: t(i.lat), lng: t(i.lng), indoor: 'yes', knownPlace: '', ...typed };
  return review('d', { get: (k) => form[k] ?? '', all: () => [] }, NOW);
};
beforeEach(() => { drafts = new Map(); items = new Map(); beforeWrite = () => {}; });

describe('the review page', () => {
  it('publishes: the decision and the public item', async () => {
    expect(await click(draft(), { title: 'Contes al parc' })).toEqual({ kind: 'published' });
    expect([...items.values()].map((i) => [i.id, i.title.ca, i.origin])).toEqual([['s-d', 'Contes al parc', 'editor']]);
    expect(drafts.get('d')).toMatchObject({ status: 'published', edited: true, decided: { u: 'f' } });
  });
  it('changes nothing when somebody was faster, before or during the click', async () => {
    expect(await click(draft(), { seen: 'an older page' })).toEqual({ kind: 'changed' });
    beforeWrite = () => { drafts.get('d')!.status = 'rejected'; };
    expect(await click(draft(), {})).toEqual({ kind: 'changed' });
    expect(items.size).toBe(0);
  });
  it('keeps the edits but does not publish without a point, or when the source says cancelled', async () => {
    expect(await click(draft({}, { lat: null, lng: null }), { title: 'Nou' })).toEqual({ kind: 'saved', but: 'location' });
    expect(drafts.get('d')!.item.title.ca).toBe('Nou');
    expect(await click(draft({ cancelledBy: ['u'] }), {})).toEqual({ kind: 'saved', but: 'cancelled' });
    expect(items.size).toBe(0);
    expect(await click(draft({ cancelledBy: ['u'] }), { confirm: 'yes' })).toEqual({ kind: 'published' });
  });
  it('refuses a live event to be edited silently', async () => expect(await click(draft({ status: 'published' }), { action: 'save' })).toEqual({ kind: 'refused', why: 'live' }));
  it('rejects only with a reason', async () => {
    expect(await click(draft(), { action: 'reject' })).toEqual({ kind: 'refused', why: 'reason' });
    expect(await click(draft(), { action: 'reject', reason: 'adults' })).toEqual({ kind: 'rejected' });
  });
  for (const [why, typed] of [
    ['value', { ageMin: '9', ageMax: '3' }], ['value', { bookingUrl: 'ftp://x' }], ['value', { lat: '12' }], ['long', { title: 'x'.repeat(121) }],
    ['point', { placeName: 'Teatre' }], ['place', { knownPlace: 'bib', placeName: 'Teatre' }], ['date', { end: '2027-01-19T10:00' }], ['date', { start: '' }],
  ] as const) it(`refuses ${JSON.stringify(typed).slice(0, 40)}: ${why}`, async () => { expect(await click(draft(), typed)).toEqual({ kind: 'refused', why }); expect(drafts.get('d')).toEqual(draft()); });
  it('a listed place brings its name, address and point', async () => {
    await click(draft(), { knownPlace: 'bib' });
    expect(items.get('s-d')).toMatchObject({ placeName: 'Biblioteca', address: 'C. Major 1', lat: 41.47, lng: 2.08 });
  });
  it('asks which version is right when the source says something else', async () => {
    const d = draft(); d.sources[0].says = { start: '2027-01-21T11:00', placeName: 'Plaça' };
    expect(await click(copy(d), {})).toEqual({ kind: 'refused', why: 'choose' });
    expect(await click(copy(d), { 'use-when': '0', start: '2027-01-22T11:00' })).toEqual({ kind: 'refused', why: 'both' });
    expect(await click(copy(d), { 'use-when': '0' })).toEqual({ kind: 'published' });
    expect(items.get('s-d')!.start).toBe('2027-01-21T11:00');
  });
});
