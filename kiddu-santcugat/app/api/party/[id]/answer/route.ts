import type { NextRequest } from 'next/server';
import { readForm, see, setCookie } from '@/lib/http';
import { answeredLast, guestCookie, guestCookieValue } from '@/lib/party-host';
import { now as clock } from '@/lib/server-context';
import { answerFrom, getParty } from '@/lib/party';
import { checkAnswer } from '@/lib/party-logic';
import { cleanName } from '@/lib/social-logic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const form = await readForm(req);
  const now = await clock();
  const p = await getParty(id, now);
  if (!p) return see(req, `/${form.lang}`);
  const page = `/${form.lang}/party/${p.id}`;
  const guest = form.get('guest');
  const isNew = guest === 'new';
  const newChild = isNew ? cleanName(form.get('newChild')) : null;
  const known = p.guests.find((g) => (isNew ? g.child.toLowerCase() === newChild?.toLowerCase() : g.id === guest));
  const keep = known ? `g=${encodeURIComponent(known.id)}&` : '';
  if (!known && !newChild) return see(req, `${page}?err=${isNew && form.get('newChild').trim() ? 'name' : 'child'}#reply`);

  const names = form.all('sibName'), foods = form.all('sibFood');
  const checked = checkAnswer(p, {
    status: form.get('status') as 'yes' | 'no',
    food: form.get('food') || undefined,
    siblings: names.map((name, i) => ({ name, food: foods[i] ?? '' })),
    adults: form.get('adults').trim() ? Number(form.get('adults')) : undefined,
    parent: form.get('parent') || undefined,
    note: form.get('note'),
  });
  if (!checked.ok) return see(req, `${page}?${keep}err=${checked.error}#reply`);
  const cookie = req.cookies.get(guestCookie(p.id))?.value;
  const own = await answeredLast(p.id, cookie);
  const r = await answerFrom(p, known?.id ?? null, newChild, checked.value, now, (stored) => ({
    own: !!stored && own(stored), sameChild: !!stored && cookie?.split('.')[0] === stored.id,
    clearNote: !!form.get('clearNote'), seenSiblings: stored && form.get('seenFor') === stored.id ? form.all('seenSib') : [], // not when they switched to another child
  }));
  if (r === 'many') return see(req, `${page}?${keep}err=many#reply`);
  if (!r) return see(req, `${page}?err=child#reply`);
  // The child is not in the address: a parent who shares it must not send others a form already set to their child.
  // `t` lets a phone that refuses cookies still get its thank-you, for a short while.
  const res = see(req, `${page}?ok=${checked.value.status}${r.note ? `&note=${r.note}` : ''}&t=${Date.now()}`);
  setCookie(res, req, guestCookie(p.id), await guestCookieValue(p.id, r.guest));
  return res;
}
