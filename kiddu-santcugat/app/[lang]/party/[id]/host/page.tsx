import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { isLang, t } from '@/lib/i18n';
import { longDate } from '@/lib/format';
import { getParty, questions } from '@/lib/party';
import { partyTitle } from '@/lib/party-logic';
import { canManage, hostCookie, isPartyHost } from '@/lib/party-host';
import { now as clock } from '@/lib/server-context';
import { origin } from '@/lib/session';
import { siteConfig } from '@/lib/config';
import HostPanel from '@/components/HostPanel';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The host's page for their own party. Only with the host key on this phone (or an editor). */
export default async function PartyHostPage({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const p = await getParty(id, await clock());
  if (!p || !(await canManage(p))) notFound();
  const base = await origin();
  const key = (await isPartyHost(p)) ? (await cookies()).get(hostCookie(p.id))?.value : undefined;
  const guestLang = sp.gl === 'ca' || sp.gl === 'es' || sp.gl === 'en' ? sp.gl : lang;
  return (
    <div className="stack party-host-page" data-testid="party-host">
      {sp.new ? (
        <div className="ready-card" data-testid="event-ready">
          <CheckCircle2 size={28} aria-hidden />
          <div><h1>{t(lang, 'hostReady')}</h1><p>{t(lang, 'hostReadyIntro')}</p></div>
        </div>
      ) : (
        <div className="page-head"><h1>{partyTitle(p, lang)}</h1><p>{longDate(p.start.slice(0, 10), lang)} · {p.start.slice(11)} · {p.venue}</p></div>
      )}
      <p><a className="btn secondary small" href={`/${lang}/party/${p.id}`}><ExternalLink className="i" size={15} aria-hidden />{t(lang, 'hostView')}</a></p>
      <HostPanel p={p} lang={lang} questions={await questions(p.id)} origin={base} guestLang={guestLang} days={siteConfig().parties?.delete_days_after_party ?? 14}
        mode="host" hostLink={key ? `${base}/${lang}/party/${p.id}/k/${key}` : undefined} flags={{ saved: !!sp.saved, error: !!sp.error, imageError: sp.imgerr }} />
    </div>
  );
}
