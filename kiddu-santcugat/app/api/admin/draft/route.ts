import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { reviewDraft } from '@/lib/gathering';
import { readForm, see } from '@/lib/http';
import { now } from '@/lib/server-context';
import { cleanText } from '@/lib/social-logic';

/** Editor actions on a draft: save edits, publish, or reject with a reason. The rules: lib/contexts/gathering/application/review-draft.ts. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return new NextResponse('Not found', { status: 404 });
  const form = await readForm(req);
  const queue = `/${form.lang}/admin/queue`, page = `${queue}/${form.get('id')}`;
  const outcome = await reviewDraft(form.get('id'), form, await now());
  switch (outcome.kind) {
    case 'missing': case 'rejected': case 'published': return see(req, queue);
    case 'saved': return see(req, outcome.but ? `${page}?error=${outcome.but}` : page);
    case 'refused': return see(req, `${page}?error=${outcome.why}`);
    // The editor's page shows what it said before, next to what it says now.
    case 'changed': return see(req, `${page}?error=changed&was=${encodeURIComponent(cleanText(form.get('seenAs'), 160))}`);
  }
}
