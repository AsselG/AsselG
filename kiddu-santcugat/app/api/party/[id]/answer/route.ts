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
  const known = !isNew && p.guests.some((g) => g.id === guest);
  const keep = known ? `g=${encodeURIComponent(guest)}&` : '';
  if (!known && !newChild) return see(req, `${page}?err=child#reply`);

  const names = form.all('sibName'), foods = form.all('sibFood');
  const checked = checkAnswer(p, {
    status: form.get('status') as 'yes' | 'no',
    food: form.get('food') || undefined,
    siblings: names.map((name, i) => ({ name, food: foods[i] ?? '' })),
    adults: Number(form.get('adults')),
    parent: form.get('parent') || undefined,
    note: form.get('note'),
  });
  if (!checked.ok) return see(req, `${page}?${keep}err=${checked.error}#reply`);
  const own = await answeredLast(p.id, req.cookies.get(guestCookie(p.id))?.value);
  const r = await answerFrom(p, known ? guest : null, newChild, checked.value, now, own, !!form.get('clearNote'));
  if (r === 'full') return see(req, `${page}?${keep}err=note#reply`);
  if (!r) return see(req, `${page}?err=child#reply`);
  // The child is not in the address: a parent who shares it must not send others a form already set to their child.
  const res = see(req, `${page}?ok=${checked.value.status}${r.note ? `&note=${r.note}` : ''}`);
  setCookie(res, req, guestCookie(p.id), await guestCookieValue(p.id, r.guest));
  return res;
}
