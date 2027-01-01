import type { NextRequest } from 'next/server';
import { readForm, see, setCookie } from '@/lib/http';
import { guestCookie } from '@/lib/party-host';
import { now as clock } from '@/lib/server-context';
import { getParty, reply } from '@/lib/party';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const form = await readForm(req);
  const now = await clock();
  const p = await getParty(id, now);
  if (!p) return see(req, `/${form.lang}`);
  const page = `/${form.lang}/party/${p.id}`;
  const names = form.all('sibName'), foods = form.all('sibFood');
  const r = await reply(p, {
    guest: form.get('guest'), newChild: form.get('newChild'),
    answer: {
      status: form.get('status') as 'yes' | 'no',
      food: form.get('food') || undefined,
      siblings: names.map((name, i) => ({ name, food: foods[i] ?? '' })),
      adults: form.get('adults').trim() ? Number(form.get('adults')) : undefined,
      parent: form.get('parent') || undefined,
      note: form.get('note'),
    },
    clearNote: !!form.get('clearNote'), seenFor: form.get('seenFor'), seenSiblings: form.all('seenSib'),
    proof: req.cookies.get(guestCookie(p.id))?.value,
  }, now);
  if (r.kind === 'refused') return see(req, `${page}?${r.childId ? `g=${encodeURIComponent(r.childId)}&` : ''}err=${r.why}#reply`);
  // The child is not in the address: a parent who shares it must not send others a form already set to their child.
  // `t` lets a phone that refuses cookies still get its thank-you, for a short while.
  const res = see(req, `${page}?ok=${r.status}${r.note ? `&note=${r.note}` : ''}&t=${Date.now()}`);
  setCookie(res, req, guestCookie(p.id), r.proof);
  return res;
}
