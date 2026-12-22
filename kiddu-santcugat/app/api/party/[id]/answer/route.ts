import type { NextRequest } from 'next/server';
import { readForm, see, setCookie } from '@/lib/http';
import { guestCookie, guestCookieValue } from '@/lib/party-host';
import { now as clock } from '@/lib/server-context';
import { answer, getParty } from '@/lib/party';
import { answerTarget, checkAnswer, keepEarlier } from '@/lib/party-logic';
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
  const value = keepEarlier(checked.value, answerTarget(p, known ? guest : null, newChild), !!form.get('clearNote'));
  const g = await answer(p, known ? guest : null, newChild, value, now);
  if (!g) return see(req, `${page}?err=child#reply`);
  const res = see(req, `${page}?g=${encodeURIComponent(g.id)}&ok=${checked.value.status}`);
  setCookie(res, req, guestCookie(p.id), guestCookieValue(p.id, g.id));
  return res;
}
