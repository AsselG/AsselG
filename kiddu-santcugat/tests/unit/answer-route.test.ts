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
    async send(f: Record<string, string>) {
      const body = new FormData();
      for (const [k, v] of Object.entries({ lang: 'en', guest: gid, status: 'yes', food: 'Pizza', ...f })) body.set(k, v);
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
  it('a note that no longer fits is refused out loud, never cut', async () => {
    for (const c of 'abcd') await phone().send({ note: c.repeat(300) });
    const before = await pau();
    expect(before.note).toBe([...'abcd'].map((c) => c.repeat(300)).join(' · '));
    expect(await phone().send({ note: 'Severe nut allergy', status: 'no' })).toContain('err=note');
    expect(await pau()).toEqual(before);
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

describe('who answered', () => {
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
