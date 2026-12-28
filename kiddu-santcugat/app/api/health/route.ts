import { NextResponse } from 'next/server';
import { store, storeKind } from '@/lib/store';

export const dynamic = 'force-dynamic';

/** Writes, reads and deletes one test value so the owner can confirm storage works when hosted.
 * `sameMoment`: five changes at once all counted (two parents answering together lose nothing). */
export async function GET() {
  const key = `health:${Date.now()}`;
  try {
    await store().set(key, { ok: true });
    const back = await store().get<{ ok: boolean }>(key);
    const n = `${key}:n`;
    await Promise.all(Array.from({ length: 5 }, () => store().update<number>(n, (v) => (v ?? 0) + 1)));
    const sameMoment = (await store().get<number>(n)) === 5;
    await store().del(key);
    await store().del(n);
    return NextResponse.json({ store: storeKind(), ok: back?.ok === true, sameMoment });
  } catch (e) {
    return NextResponse.json({ store: storeKind(), ok: false, error: String(e) }, { status: 500 });
  }
}
