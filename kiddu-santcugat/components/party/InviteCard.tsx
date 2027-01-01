import { CalendarDays, CalendarPlus, Clock, MapPin, PartyPopper, Send } from 'lucide-react';
import { fullDate, longDate } from '@/lib/format';
import { t } from '@/lib/i18n';
import { mapLink, partyTitle, type Party } from '@/lib/party-logic';
import type { Lang } from '@/lib/types';

/** The invitation itself: what, when, where. `time`: with the end, when there is one. */
export default function InviteCard({ p, lang, time, origin }: { p: Party; lang: Lang; time: string; origin: string }) {
  const day = p.start.slice(0, 10);
  const webcal = `${origin.replace(/^https?:/, 'webcal:')}/api/party/${p.id}/ics?lang=${lang}`;
  return (
    <article className={`invite-card${p.image ? ' has-image' : ''}`} data-testid="invite-card">
      {p.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="invite-image" src={`/api/party/${p.id}/image/${p.image.id}`} alt={t(lang, 'imgAlt', { title: partyTitle(p, lang) })} data-testid="party-image" />
      )}
      <div className="invite-confetti" aria-hidden />
      <p className="invite-eyebrow"><PartyPopper className="i" size={16} aria-hidden />{t(lang, 'partyInvited')}</p>
      <h1 data-testid="party-title">{partyTitle(p, lang)}</h1>
      {p.hostName && <p className="invite-host">{t(lang, 'partyHost', { name: p.hostName })}</p>}
      <dl className="invite-facts">
        <div><dt><CalendarDays className="i" size={18} aria-hidden /><span className="sr-only">{t(lang, 'partyWhen')}</span></dt>
          <dd data-testid="party-date" data-day={day}>{longDate(day, lang)}</dd></div>
        <div><dt><Clock className="i" size={18} aria-hidden /><span className="sr-only">{t(lang, 'partyWhen')}</span></dt>
          <dd data-testid="party-time">{time}</dd></div>
        <div><dt><MapPin className="i" size={18} aria-hidden /><span className="sr-only">{t(lang, 'partyWhere')}</span></dt>
          <dd><span data-testid="party-venue">{p.venue}</span>{p.address && <span className="invite-address">{p.address}</span>}
            <a className="invite-map" href={mapLink(p)} target="_blank" rel="noopener" data-testid="party-map">{t(lang, 'partyMap')}</a></dd></div>
      </dl>
      {p.message && <p className="invite-message" data-testid="party-message">{p.message}</p>}
      <div className="invite-actions">
        <a className="btn invite-btn" href="#reply"><Send className="i" size={17} aria-hidden />{t(lang, 'partyReply')}</a>
        <a className="btn secondary" href={`/api/party/${p.id}/ics?lang=${lang}`} data-testid="party-calendar"><CalendarPlus className="i" size={17} aria-hidden />{t(lang, 'partyCalendar')}</a>
      </div>
      {p.rsvpBy && <p className="invite-rsvp">{t(lang, 'partyReplyBy', { date: fullDate(p.rsvpBy, lang) })}</p>}
      <p className="invite-subscribe"><a href={webcal} data-testid="party-subscribe">{t(lang, 'partySubscribe')}</a> · {t(lang, 'partySubscribeHelp')}</p>
    </article>
  );
}
