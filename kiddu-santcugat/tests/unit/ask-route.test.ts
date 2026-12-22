import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, expect, it } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'kiddu-ask-'));
process.env.KIDDU_STORE_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const { POST } = await import('../../app/api/party/[id]/ask/route');
const { ask, createParty, questions } = await import('../../lib/party');
const { MAX_QUESTIONS } = await import('../../lib/party-logic');

/** Independent review 2026-12-20, finding 7: the family was told "the host will answer" although nothing was saved. */
it('a question that cannot be saved is not reported as sent', async () => {
  const p = await createParty({ honoree: 'Laia', start: '2099-01-15T17:30', venue: 'Park', menu: [] }, '2026-12-22T10:00');
  const send = async (q: string) => {
    const body = new FormData(); body.set('lang', 'en'); body.set('question', q);
    const res = await POST(new NextRequest(`http://localhost/api/party/${p.id}/ask`, { method: 'POST', body }), { params: Promise.resolve({ id: p.id }) });
    return res.headers.get('location');
  };
  expect(await send('Is there parking?')).toContain('asked=1');
  for (let i = 1; i < MAX_QUESTIONS; i++) await ask(p, `Q${i}`, undefined, '2026-12-22T10:00');
  expect(await send('One too many?')).toContain('qerr=full');
  expect(await questions(p.id)).toHaveLength(MAX_QUESTIONS);
});
