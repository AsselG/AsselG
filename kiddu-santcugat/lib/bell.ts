import 'server-only';
import type { NextRequest } from 'next/server';
import { adminCookieFor, isAdmin } from './admin';

/** Who may ring a daily job: Netlify's scheduled function (Bearer = KIDDU_ADMIN_KEY) or a signed-in editor. */
export async function mayRunJobs(req: NextRequest): Promise<boolean> {
  const bearer = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? '';
  return !!(bearer && adminCookieFor(bearer)) || (await isAdmin());
}
