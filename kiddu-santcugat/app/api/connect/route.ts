import type { NextRequest } from 'next/server';
import { acceptRequest, connectFamilies, declineRequest, disconnectFamilies, profileById, profileByInvite, requestConnection } from '@/lib/social';
import { readForm, see, setProfileCookie } from '@/lib/http';
import { currentProfile, profileOrNew } from '@/lib/session';
import { now } from '@/lib/server-context';

/** One endpoint for every connection action: invite (personal link), request, accept, decline, remove. */
export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const action = form.get('action');
  const home = `/${form.lang}/me`;

  if (action === 'invite') {
    const inviter = await profileByInvite(form.get('token'));
    if (!inviter) return see(req, home);
    const who = await profileOrNew(form, await now());
    if (!who) return see(req, `/${form.lang}/f/${form.get('token')}?error=name`);
    const r = await connectFamilies(who.family, inviter);
    const res = see(req, r === 'limit' ? `${home}?error=limit` : home);
    if (who.created) setProfileCookie(res, req, who.family);
    return res;
  }

  const me = await currentProfile();
  if (!me) return see(req, `${home}?need=profile`);
  const other = await profileById(form.get('id'));
  if (!other) return see(req, home);

  if (action === 'request') {
    await requestConnection(me, other);
    return see(req, form.get('back') === 'class' && me.groupIds[0] ? `/${form.lang}/class/${me.groupIds.find((g) => other.groupIds.includes(g)) ?? me.groupIds[0]}` : home);
  }
  if (action === 'accept' && (await acceptRequest(me, other)) === 'limit') return see(req, `${home}?error=limit`);
  if (action === 'decline') await declineRequest(me, other.id);
  if (action === 'remove') await disconnectFamilies(me, other);
  return see(req, home);
}
