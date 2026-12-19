import { NextResponse, type NextRequest } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { readForm, see } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { clearAnswer, createParty, deleteParty, getParty, newGuest, saveParty } from '@/lib/party';
import { MAX_GUESTS, parseMenu, validDate, validTime, type Party } from '@/lib/party-logic';
import { cleanName, cleanText } from '@/lib/social-logic';

type Form = Awaited<ReturnType<typeof readForm>>;

/** Details from the host form, or null when something required is missing or invalid. */
function details(f: Form): Omit<Party, 'id' | 'guests' | 'createdAt'> | null {
  const honoree = cleanName(f.get('honoree'));
  const date = f.get('date'), time = f.get('time'), end = f.get('end');
  const venue = cleanText(f.get('venue'), 60);
  const menu = parseMenu(f.get('menu'));
  const ageN = Number(f.get('age'));
  const rsvpBy = f.get('rsvpBy');
  if (!honoree || !validDate(date) || !validTime(time) || !venue || menu.length === 0) return null;
  if (end && !validTime(end)) return null;
  return {
    honoree, age: Number.isInteger(ageN) && ageN >= 1 && ageN <= 18 ? ageN : undefined,
    hostName: cleanText(f.get('hostName'), 40) || undefined, start: `${date}T${time}`, end: end || undefined,
    venue, address: cleanText(f.get('address'), 120) || undefined,
    message: f.get('message').replace(/\r/g, '').trim().slice(0, 400) || undefined,
    rsvpBy: validDate(rsvpBy) ? rsvpBy : undefined, menu,
  };
}

const children = (raw: string) => raw.split(/\n|,/).map((s) => cleanName(s)).filter((s): s is string => !!s);

export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return new NextResponse('Not found', { status: 404 });
  const f = await readForm(req);
  const now = await clock();
  const list = `/${f.lang}/admin/parties`;
  const action = f.get('action');

  if (action === 'create') {
    const d = details(f);
    if (!d) return see(req, `${list}?error=1`);
    const p = await createParty(d, now);
    p.guests = children(f.get('children')).slice(0, MAX_GUESTS).map(newGuest);
    await saveParty(p);
    return see(req, `${list}/${p.id}`);
  }

  const p = await getParty(f.get('id'), now);
  if (!p) return see(req, list);
  const page = `${list}/${p.id}`;
  if (action === 'update') {
    const d = details(f);
    if (!d) return see(req, `${page}?error=1`);
    await saveParty({ ...p, ...d });
  } else if (action === 'addGuests') {
    const have = new Set(p.guests.map((g) => g.child.toLowerCase()));
    for (const name of children(f.get('children'))) {
      if (p.guests.length >= MAX_GUESTS || have.has(name.toLowerCase())) continue;
      have.add(name.toLowerCase());
      p.guests.push(newGuest(name));
    }
    await saveParty(p);
  } else if (action === 'removeGuest') {
    const id = f.get('guest');
    await clearAnswer(p.id, id);
    await saveParty({ ...p, guests: p.guests.filter((g) => g.id !== id) });
  } else if (action === 'delete') {
    await deleteParty(p.id);
    return see(req, list);
  }
  return see(req, `${page}?saved=1`);
}
