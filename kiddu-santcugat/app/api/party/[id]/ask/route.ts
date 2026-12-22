import type { NextRequest } from 'next/server';
import { readForm, see } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { ask, getParty } from '@/lib/party';
import { cleanName, cleanText } from '@/lib/social-logic';

/** A family asks the host a question (instead of asking in a group chat). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await readForm(req);
  const now = await clock();
  const p = await getParty(id, now);
  if (!p) return see(req, `/${f.lang}`);
  const page = `/${f.lang}/party/${p.id}`;
  const text = cleanText(f.get('question'), 300);
  if (!text) return see(req, `${page}?qerr=1#qa`);
  if (!(await ask(p, text, cleanName(f.get('name')) ?? undefined, now))) return see(req, `${page}?qerr=full#qa`); // not saved: say so
  return see(req, `${page}?asked=1#qa`);
}
