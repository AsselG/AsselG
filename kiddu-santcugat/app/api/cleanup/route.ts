import { NextResponse, type NextRequest } from 'next/server';
import { mayRunJobs } from '@/lib/bell';
import { purgeExpired } from '@/lib/cleanup';
import { now } from '@/lib/server-context';

/** Called daily by netlify/functions/cleanup.mjs, or by a signed-in editor. Hidden from everyone else. */
export async function POST(req: NextRequest) {
  if (!(await mayRunJobs(req))) return new NextResponse('Not found', { status: 404 });
  return NextResponse.json(await purgeExpired(await now()));
}
