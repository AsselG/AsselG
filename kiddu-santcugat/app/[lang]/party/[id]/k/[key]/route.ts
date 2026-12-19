import { NextResponse, type NextRequest } from 'next/server';
import { isLang } from '@/lib/i18n';
import { see, setCookie } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { getParty, hostKeyMatches } from '@/lib/party';
import { hostCookie } from '@/lib/party-host';

/** The private host link: remembers the key on this phone, then opens the host page. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ lang: string; id: string; key: string }> }) {
  const { lang, id, key } = await params;
  const p = isLang(lang) ? await getParty(id, await clock()) : null;
  if (!p || !hostKeyMatches(p, key)) return new NextResponse('Not found', { status: 404 });
  const res = see(req, `/${lang}/party/${p.id}/host`);
  setCookie(res, req, hostCookie(p.id), key);
  return res;
}
