import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { BellRing, CheckCircle2, Settings2 } from 'lucide-react';
import AnswerForm from '@/components/party/AnswerForm';
import GuestList from '@/components/party/GuestList';
import HostUpdates from '@/components/party/HostUpdates';
import InviteCard from '@/components/party/InviteCard';
import Questions from '@/components/party/Questions';
import { longDate } from '@/lib/format';
import { isLang, t } from '@/lib/i18n';
import { getParty, partyDaysKept, questions } from '@/lib/party';
import { answeredLast, canManage, claimedChild, guestCookie } from '@/lib/party-host';
import { partyTitle, publicQuestions, replyForm } from '@/lib/party-logic';
import { now as clock } from '@/lib/server-context';
import { origin } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const robots = { index: false, follow: false, nocache: true };
  if (!isLang(lang)) return { robots };
  const p = await getParty(id, await clock());
  if (!p) return { robots };
  const title = partyTitle(p, lang);
  const description = `${longDate(p.start.slice(0, 10), lang)} · ${p.start.slice(11)} · ${p.venue}`;
  // Link previews (WhatsApp, Messages…) need an absolute address for the picture.
  const images = p.image ? [{ url: `${await origin()}/api/party/${p.id}/image/${p.image.id}` }] : undefined;
  return { title, description, robots, openGraph: { title, description, images }, twitter: { card: images ? 'summary_large_image' : 'summary', title, description, images } };
}

export default async function PartyPage({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const p = await getParty(id, await clock());
  if (!p) notFound();

  const cookie = (await cookies()).get(guestCookie(p.id))?.value, base = await origin();
  const form = replyForm(p, sp.g, claimedChild(cookie), await answeredLast(p.id, cookie));
  const justSent = Math.abs(Date.now() - Number(sp.t)) < 120_000;
  const time = `${p.start.slice(11)}${p.end ? `–${p.end}` : ''}`;
  const changeText = form.changed.map((w) => w === 'date' ? t(lang, 'partyChangedDate', { v: longDate(p.start.slice(0, 10), lang) })
    : w === 'time' ? t(lang, 'partyChangedTime', { v: time }) : t(lang, 'partyChangedPlace', { v: p.venue })).join('; ');

  return (
    <div className="party stack">
      {(await canManage(p)) && <p className="manage-bar"><a className="btn secondary small" href={`/${lang}/party/${p.id}/host`} data-testid="party-manage"><Settings2 className="i" size={15} aria-hidden />{t(lang, 'partyManage')}</a></p>}
      {form.changed.length > 0 && (
        <p className="alert warn" role="status" data-testid="party-changed"><BellRing className="i" size={17} aria-hidden />{t(lang, 'partyChanged', { what: changeText })}</p>
      )}
      <InviteCard p={p} lang={lang} time={time} origin={base} />

      <HostUpdates p={p} lang={lang} />

      {sp.ok && form.child && (
        <p className="alert ok" role="status" data-testid="party-thanks"><CheckCircle2 className="i" size={17} aria-hidden />
          {sp.ok === 'yes' ? t(lang, 'partyThanksYes', { name: form.child.child }) : t(lang, 'partyThanksNo')} {t(lang, 'partyChange')}
          {(sp.note === 'removed' || sp.note === 'kept') && <strong data-testid="party-note-result"> {t(lang, sp.note === 'removed' ? 'partyNoteRemoved' : 'partyNoteStays')}</strong>}</p>
      )}

      {sp.ok && !form.child && justSent && (
        <p className="alert ok" role="status" data-testid="party-thanks"><CheckCircle2 className="i" size={17} aria-hidden />{t(lang, 'partyThanksPlain')}</p>
      )}

      <AnswerForm p={p} lang={lang} form={form} error={sp.err} noteRemoved={sp.note === 'removed'} />

      <GuestList p={p} lang={lang} />
      <Questions partyId={p.id} lang={lang} questions={publicQuestions(await questions(p.id))} asked={!!sp.asked} error={sp.qerr} />
      <p className="note">{t(lang, 'partyNoChat')} {t(lang, 'partyPrivacy', { days: partyDaysKept() })}</p>
    </div>
  );
}
