import type { NextRequest } from 'next/server';
import { readForm, see, setCookie } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { answer, getParty } from '@/lib/party';
import { checkAnswer } from '@/lib/party-logic';
import { cleanName } from '@/lib/social-logic';
import { guestCookie, guestCookieValue, verifiedGuestId } from '@/lib/guest-cookie';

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
  // Only the phone that answered for this child is shown its private note, so only that phone can clear it.
  // From any other phone an empty note or name keeps what the family wrote (an answer replaces everything else).
  const target = known ? p.guests.find((x) => x.id === guest) : p.guests.find((x) => x.child.toLowerCase() === newChild!.toLowerCase());
  let value = checked.value;
  if (target && verifiedGuestId(p.id, req.cookies.get(guestCookie(p.id))?.value) !== target.id) {
    value = { ...value, note: value.note ?? target.note, parent: value.parent ?? target.parent };
  }
  const g = await answer(p, known ? guest : null, newChild, value, now);
  if (!g) return see(req, `${page}?err=child#reply`);
  const res = see(req, `${page}?g=${encodeURIComponent(g.id)}&ok=${checked.value.status}`);
  setCookie(res, req, guestCookie(p.id), guestCookieValue(p.id, g.id));
  return res;
}
