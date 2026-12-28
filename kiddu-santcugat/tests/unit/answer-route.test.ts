import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-answer-'));
process.env.KIDDU_STORE_DIR = dir;
process.env.KIDDU_ADMIN_KEY = 'unit-test-admin-key';
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const { POST } = await import('../../app/api/party/[id]/answer/route');
const { createHostedParty, getParty } = await import('../../lib/party');

const NOW = '2026-12-28T10:00';
let id = '', gid = '';
beforeEach(async () => {
  const made = await createHostedParty({ honoree: 'Laia', start: '2099-01-15T17:30', venue: 'Park', menu: ['Pizza'] }, ['Pau', 'Ona'], NOW);
  id = made!.party.id; gid = made!.party.guests[0].id;
});

/** One family phone: keeps its cookie between answers, like a browser. */
function phone() {
  let cookie = '';
  return {
    get cookie() { return cookie; },
    set cookie(v: string) { cookie = v; },
    async send(f: Record<string, string | string[]>) {
      const body = new FormData();
      for (const [k, v] of Object.entries({ lang: 'en', guest: gid, status: 'yes', food: 'Pizza', ...f })) for (const x of [v].flat()) body.append(k, x);
      const res = await POST(new NextRequest(`http://localhost/api/party/${id}/answer`, { method: 'POST', body, headers: cookie ? { cookie } : {} }), { params: Promise.resolve({ id }) });
      const c = res.cookies.get(`kiddu_party_${id}`);
      if (c) cookie = `${c.name}=${c.value}`;
      return res.headers.get('location')!;
    },
  };
}
const pau = async () => (await getParty(id, NOW))!.guests[0];

/** Reviews 2026-12-22 and 2026-12-28: a child's allergy must never disappear through ordinary use. */
describe('what a family wrote is not lost', () => {
  it("a second parent's note is added to the first parent's, also when they write again", async () => {
    const mum = phone(), dad = phone();
    await mum.send({ parent: 'Marta', note: 'Severe nut allergy' });
    await dad.send({ parent: 'Jordi', note: 'I pick him up at 19:30' });
    await dad.send({ note: 'Sorry, 20:00' }); // his phone answered last: still no reason to drop her note
    const note = (await pau()).note!;
    for (const part of ['Severe nut allergy', 'I pick him up at 19:30', 'Sorry, 20:00']) expect(note).toContain(part);
  });
  it('the same note sent twice is kept once', async () => {
    const mum = phone();
    await mum.send({ note: 'Severe nut allergy' });
    await mum.send({ note: 'Severe nut allergy' });
    expect((await pau()).note).toBe('Severe nut allergy');
  });
  it('every note is accepted, however many came before, and the first and last are always there', async () => {
    await phone().send({ note: 'Severe nut allergy' });
    for (let i = 0; i < 120; i++) expect(await phone().send({ note: `${i} ${'x'.repeat(290)}` })).toContain('ok=yes');
    await phone().send({ note: 'Also celiac' });
    const note = (await pau()).note!;
    expect(note.startsWith('Severe nut allergy · ')).toBe(true);
    expect(note.endsWith(' · Also celiac')).toBe(true);
    expect(note, 'the host is told that some in the middle were left out').toContain(' · […] · ');
    expect(note.length).toBeLessThan(100 * 303);
  });
  it('an earlier note written again to correct someone is added again', async () => {
    const mum = phone(), dad = phone();
    await mum.send({ note: 'Nut allergy' });
    await dad.send({ note: 'No allergies' });
    await mum.send({ note: 'Nut allergy' });
    expect((await pau()).note).toBe('Nut allergy · No allergies · Nut allergy');
  });
  it('only the phone that answered last can remove earlier notes, and is told what happened', async () => {
    const mum = phone(), dad = phone();
    await mum.send({ note: 'Severe nut allergy' });
    await dad.send({ clearNote: '1' });
    expect((await pau()).note).toBe('Severe nut allergy');
    expect(await mum.send({ clearNote: '1' })).toContain('note=kept'); // dad answered since
    expect((await pau()).note).toBe('Severe nut allergy');
    expect(await mum.send({ clearNote: '1' })).toContain('note=removed');
    expect((await pau()).note).toBeUndefined();
    await mum.send({ note: 'Lactose' });
    await mum.send({ clearNote: '1', note: 'Gluten' }); // remove and write anew = replace
    expect((await pau()).note).toBe('Gluten');
  });
  it('answers sent at the same moment both keep their notes', async () => {
    for (let i = 0; i < 10; i++) {
      await Promise.all([phone().send({ note: `Allergy ${i}` }), phone().send({}), phone().send({ status: 'no' })]);
      expect((await pau()).note).toContain(`Allergy ${i}`);
      const again = await createHostedParty({ honoree: 'Laia', start: '2099-01-15T17:30', venue: 'Park', menu: ['Pizza'] }, ['Pau'], NOW);
      id = again!.party.id; gid = again!.party.guests[0].id;
    }
  });
});

/** Review 2026-12-28 round 4, B1: "does not fit" told strangers that a note exists, how long it is and when a guess was right. */
it('the reply never depends on a private note: same messages, same replies, with or without one', async () => {
  const run = async (hidden?: string) => {
    const made = await createHostedParty({ honoree: 'Laia', start: '2099-01-15T17:30', venue: 'Park', menu: ['Pizza'] }, ['Pau'], NOW);
    id = made!.party.id; gid = made!.party.guests[0].id;
    await phone().send({ parent: 'Marta', ...(hidden && { note: hidden }) });
    const out: string[] = [], stranger = phone();
    for (const c of 'abcdef') out.push(await phone().send({ note: c.repeat(300) }));
    for (const guess of ['Celiac', 'Nut allergy', 'nut allergy', '']) out.push(await stranger.send({ note: guess }), await phone().send({ note: guess, clearNote: '1' }));
    out.push(await stranger.send({ clearNote: '1' }));
    return out.map((to) => to.replace(id, 'ID').replace(/&t=\d+/, ''));
  };
  const without = await run();
  for (const hidden of ['Nut allergy', 'Celiac', 'z'.repeat(300)]) expect(await run(hidden)).toEqual(without);
});

/** Review 2026-12-28 round 4, M1: a form may only erase what it showed. */
describe('brothers, sisters and adults', () => {
  const ona = { sibName: ['Ona', '', ''], sibFood: ['Pizza', '', ''] }, blank = { sibName: ['', '', ''], sibFood: ['', '', ''], adults: '' };
  const sibs = async () => (await pau()).siblings.map((s) => s.name);
  it('stay when a form that did not show them is sent', async () => {
    await phone().send({ ...ona, adults: '2' });
    await phone().send(blank);
    expect(await sibs()).toEqual(['Ona']);
    expect((await pau()).adults).toBe(2);
    await phone().send({ ...blank, sibName: ['Biel', '', ''], sibFood: ['Pizza', '', ''] });
    expect((await sibs()).sort()).toEqual(['Biel', 'Ona']);
  });
  it('go when the form showed them and the family took them out', async () => {
    await phone().send({ ...ona, adults: '2' });
    await phone().send({ ...blank, seenFor: gid, seenSib: ['Ona'], adults: '0' });
    expect(await sibs()).toEqual([]);
    expect((await pau()).adults).toBe(0);
  });
  it('of another child stay when the family switched the form to that child', async () => {
    await phone().send(ona);
    await phone().send({ ...blank, seenFor: 'gOther01', seenSib: ['Ona'] });
    expect(await sibs()).toEqual(['Ona']);
  });
  it('one added on another phone meanwhile is not lost', async () => {
    await phone().send(ona);
    await phone().send({ sibName: ['Ona', 'Biel', ''], sibFood: ['Pizza', 'Pizza', ''], seenFor: gid, seenSib: ['Ona'] }); // while mum has the page open
    await phone().send({ ...ona, seenFor: gid, seenSib: ['Ona'] });
    expect((await sibs()).sort()).toEqual(['Biel', 'Ona']);
  });
  it('when together they are too many, the family is asked instead of losing one', async () => {
    await phone().send({ sibName: ['Ona', 'Biel', ''], sibFood: ['Pizza', 'Pizza', ''] });
    const to = await phone().send({ sibName: ['Nil', 'Jan', ''], sibFood: ['Pizza', 'Pizza', ''] });
    expect(to).toContain(`g=${gid}&err=many`);
    expect(await sibs()).toEqual(['Ona', 'Biel']);
    expect(await phone().send({ guest: 'new', newChild: 'pau', sibName: ['Nil', 'Jan', ''], sibFood: ['Pizza', 'Pizza', ''] })).toContain(`g=${gid}&err=many`);
  });
});

it('a name with signs we do not accept is explained, not called missing', async () => {
  expect(await phone().send({ guest: 'new', newChild: 'Biel P.' })).toContain('err=name');
  expect(await phone().send({ sibName: ['Ona (2)'], sibFood: ['Pizza'] })).toContain('err=name');
  expect(await phone().send({ guest: 'new', newChild: ' ' })).toContain('err=child');
});

describe('who answered', () => {
  it('a double tap on Send keeps the name', async () => {
    const mum = phone();
    await mum.send({ parent: 'Marta' });
    const before = mum.cookie;
    await mum.send({ status: 'no' });
    mum.cookie = before; // the second tap left before the first reply arrived
    await mum.send({ status: 'no' });
    expect((await pau()).parent).toBe('Marta');
  });
  it("another phone's answer without a name is not shown as answered by the first parent", async () => {
    await phone().send({ parent: 'Marta' });
    await phone().send({ status: 'no' });
    expect((await pau()).parent).toBeUndefined();
  });
  it('the same phone keeps its name when the field is left empty', async () => {
    const mum = phone();
    await mum.send({ parent: 'Marta' });
    await mum.send({ status: 'no' });
    expect((await pau()).parent).toBe('Marta');
  });
  it('after answering, the address does not carry the child, so sharing it does not answer for them', async () => {
    const to = await phone().send({});
    expect(to).toContain('ok=yes');
    expect(to).not.toContain('g=');
  });
});

/** Review 2026-12-22, finding 1: a guest's cookie must not let anyone test guesses of the admin key. */
it('the guest cookie does not depend on the admin key', async () => {
  const { createHmac } = await import('node:crypto');
  const mum = phone();
  await mum.send({});
  const sig = mum.cookie.split('.').pop();
  const g = await pau();
  for (const v of [`kiddu-guest-v1:${id}:${gid}`, `kiddu-guest-v2:${id}:${gid}:${g.answeredMs}`]) expect(createHmac('sha256', 'unit-test-admin-key').update(v).digest('base64url')).not.toBe(sig);
});
