import type { NextRequest } from 'next/server';
import { groupByInvite, joinGroup } from '@/lib/social';
import { readForm, see, setProfileCookie } from '@/lib/http';
import { profileOrNew } from '@/lib/session';
import { now as clock } from '@/lib/server-context';

/** Joining a class uses the family profile on this phone; without one, a first name creates it. */
export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const invite = form.get('invite');
  const g = await groupByInvite(invite);
  if (!g) return see(req, `/${form.lang}/class`);
  const now = await clock();
  const who = await profileOrNew(form, now);
  if (!who) return see(req, `/${form.lang}/g/${invite}?error=name`);
  await joinGroup(g, who.family, now);
  const res = see(req, `/${form.lang}/class/${g.id}`);
  if (who.created) setProfileCookie(res, req, who.family);
  return res;
}
