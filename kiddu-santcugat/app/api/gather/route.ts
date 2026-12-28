import { NextResponse, type NextRequest } from 'next/server';
import { mayRunJobs } from '@/lib/bell';
import { siteConfig } from '@/lib/config';
import { see } from '@/lib/http';
import { isLang } from '@/lib/i18n';
import { now } from '@/lib/server-context';
import { runPipeline } from '@/pipeline/run';

/**
 * The daily gathering of real events and places (netlify/functions/gather.mjs), or an editor's "Read the sources now".
 * Only structured sources: no AI, no cost. ?type=rss or ?type=overpass reads one kind, so each call stays short.
 */
export async function POST(req: NextRequest) {
  if (!(await mayRunJobs(req))) return new NextResponse('Not found', { status: 404 });
  const type = req.nextUrl.searchParams.get('type'), back = req.nextUrl.searchParams.get('back');
  const run = await runPipeline({ area: siteConfig().area.default, ai: false, tidy: true, now: await now(), types: type ? [type] : undefined });
  return isLang(back ?? '') ? see(req, `/${back}/admin`) : NextResponse.json(run);
}
