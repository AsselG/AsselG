import type { NextRequest } from 'next/server';
import { readForm, see, setCookie } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { createHostedParty, setPartyImage } from '@/lib/party';
import { readImage } from '@/lib/party-image';
import { readChildren, readDetails } from '@/lib/party-form';
import { hostCookie } from '@/lib/party-host';
import { siteConfig } from '@/lib/config';

/** Any parent creates a party (no account). The phone keeps the private host key in a cookie. */
export async function POST(req: NextRequest) {
  const f = await readForm(req);
  const back = `/${f.lang}/create/birthday`;
  if (siteConfig().parties?.max_new_per_day === 0) return see(req, `${back}?err=closed`);
  const d = readDetails(f.get);
  if (!d.ok) return see(req, `${back}?err=fields`); // the form checks first; this is for phones without JavaScript
  const file = f.file('image');
  const img = file ? await readImage(file) : null;
  if (img && !img.ok) return see(req, `${back}?err=${img.error}`);
  const made = await createHostedParty(d.value, readChildren(f.get('children')), await clock());
  if (!made) return see(req, `${back}?err=limit`);
  if (img?.ok) await setPartyImage(made.party, img.bytes, img.type);
  const res = see(req, `/${f.lang}/party/${made.party.id}/host?new=1`);
  setCookie(res, req, hostCookie(made.party.id), made.hostKey);
  return res;
}
