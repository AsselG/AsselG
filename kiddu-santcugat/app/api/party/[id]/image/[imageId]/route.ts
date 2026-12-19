import { NextResponse, type NextRequest } from 'next/server';
import { now as clock } from '@/lib/server-context';
import { getParty, partyImage } from '@/lib/party';

/** The invitation picture. Anyone with the invitation can see it (also link previews). Never cached by the CDN, so a removed picture is gone. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; imageId: string }> }) {
  const { id, imageId } = await params;
  const p = await getParty(id, await clock());
  const img = p ? await partyImage(p, imageId) : null;
  if (!img) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(Buffer.from(img.bytes), {
    headers: { 'content-type': img.type, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" },
  });
}
