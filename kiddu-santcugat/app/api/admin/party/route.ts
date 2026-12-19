import { NextResponse, type NextRequest } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { readForm, see } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { createParty, newGuest, saveParty } from '@/lib/party';
import { MAX_GUESTS } from '@/lib/party-logic';
import { readChildren, readDetails } from '@/lib/party-form';

/** An editor creates a party. Everything after that goes through /api/party/[id]/host (editor or host). */
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return new NextResponse('Not found', { status: 404 });
  const f = await readForm(req);
  const list = `/${f.lang}/admin/parties`;
  const d = readDetails(f.get, true);
  if (!d.ok) return see(req, `${list}?error=1`);
  const p = await createParty(d.value, await clock());
  p.guests = readChildren(f.get('children')).slice(0, MAX_GUESTS).map(newGuest);
  await saveParty(p);
  return see(req, `${list}/${p.id}`);
}
