import { NextResponse, type NextRequest } from 'next/server';
import { isLang } from '@/lib/i18n';
import { now as clock } from '@/lib/server-context';
import { getParty } from '@/lib/party';
import { partyIcs, partyTitle } from '@/lib/party-logic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getParty(id, await clock());
  if (!p) return new NextResponse('Not found', { status: 404 });
  const l = req.nextUrl.searchParams.get('lang') ?? 'ca';
  const lang = isLang(l) ? l : 'ca';
  const url = new URL(`/${lang}/party/${p.id}`, req.url).toString();
  return new NextResponse(partyIcs(p, url, partyTitle(p, lang), new Date().toISOString()), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="party-${p.honoree.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics"`, 'cache-control': 'no-store' },
  });
}
