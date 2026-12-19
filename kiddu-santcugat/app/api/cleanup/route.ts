import { NextResponse, type NextRequest } from 'next/server';
import { adminCookieFor, isAdmin } from '@/lib/admin';
import { purgeExpired } from '@/lib/cleanup';
import { now } from '@/lib/server-context';

/** Called daily by netlify/functions/cleanup.mjs (Bearer = KIDDU_ADMIN_KEY), or by a signed-in editor. Hidden from everyone else. */
export async function POST(req: NextRequest) {
  const bearer = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? '';
  if (!(bearer && adminCookieFor(bearer)) && !(await isAdmin())) return new NextResponse('Not found', { status: 404 });
  return NextResponse.json(await purgeExpired(await now()));
}
