import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang } from '@/lib/i18n';
import { requireAdmin } from '@/lib/admin';
import { getParty, questions } from '@/lib/party';
import { partyTitle } from '@/lib/party-logic';
import { now as clock } from '@/lib/server-context';
import { origin } from '@/lib/session';
import { siteConfig } from '@/lib/config';
import AdminNav from '@/components/AdminNav';
import HostPanel from '@/components/HostPanel';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin · party', robots: { index: false, follow: false } };

export default async function PartyAdmin({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  await requireAdmin();
  const sp = await searchParams;
  const p = await getParty(id, await clock());
  if (!p) notFound();
  const guestLang = sp.gl === 'es' || sp.gl === 'en' ? sp.gl : 'ca';
  return (
    <div className="stack" data-testid="party-host">
      <div className="page-head"><h1>{partyTitle(p, lang)}</h1><p>{p.start.replace('T', ' ')} · {p.venue}</p></div>
      <AdminNav lang={lang} active="parties" />
      <HostPanel p={p} lang={lang} questions={await questions(p.id)} origin={await origin()} guestLang={guestLang} days={siteConfig().parties?.delete_days_after_party ?? 14}
        mode="admin" flags={{ saved: !!sp.saved, error: !!sp.error, imageError: sp.imgerr }} />
    </div>
  );
}
