import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { createGroup } from '@/lib/social';
import { cleanText } from '@/lib/social-logic';
import { readForm, see } from '@/lib/http';
import { now } from '@/lib/server-context';

/** Creating class groups is for signed-in editors (the owner/AFA) only. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return new NextResponse('Not found', { status: 404 });
  const form = await readForm(req);
  const name = cleanText(form.get('name'), 60);
  if (!name) return see(req, `/${form.lang}/groups/new`);
  const g = await createGroup(name, await now());
  return see(req, `/${form.lang}/groups/new?created=${g.id}`);
}
