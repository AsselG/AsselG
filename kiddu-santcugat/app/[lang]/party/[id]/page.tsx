import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { CalendarDays, CalendarPlus, CheckCircle2, Clock, MapPin, PartyPopper, Send, Utensils } from 'lucide-react';
import { isLang, t, type Key } from '@/lib/i18n';
import { fullDate, longDate } from '@/lib/format';
import { now as clock } from '@/lib/server-context';
import { getParty } from '@/lib/party';
import { counts, foodTotals, mapLink, MAX_SIBLINGS, partyTitle } from '@/lib/party-logic';
import { siteConfig } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }): Promise<Metadata> {
  const { lang, id } = await params;
  const robots = { index: false, follow: false, nocache: true };
  if (!isLang(lang)) return { robots };
  const p = await getParty(id, await clock());
  if (!p) return { robots };
  const title = partyTitle(p, lang);
  const description = `${longDate(p.start.slice(0, 10), lang)} · ${p.start.slice(11)} · ${p.venue}`;
  return { title, description, robots, openGraph: { title, description } };
}

const ERRORS: Record<string, Key> = { food: 'partyErrFood', child: 'partyErrChild', sibling: 'partyErrSibling', status: 'partyErrStatus' };

export default async function PartyPage({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const p = await getParty(id, await clock());
  if (!p) notFound();

  // This device answered before: pre-select that child and fill in its answer (the private note too: it is theirs).
  const mine = (await cookies()).get(`kiddu_party_${p.id}`)?.value;
  const chosenId = sp.g ?? mine;
  const chosen = p.guests.find((g) => g.id === chosenId);
  const own = chosen && chosen.id === mine ? chosen : undefined;
  const c = counts(p);
  const totals = foodTotals(p);
  const day = p.start.slice(0, 10);
  const time = `${p.start.slice(11)}${p.end ? `–${p.end}` : ''}`;
  const status = { yes: t(lang, 'partyStatusYes'), no: t(lang, 'partyStatusNo'), pending: t(lang, 'partyStatusPending') };
  const days = siteConfig().parties?.delete_days_after_party ?? 14;
  const siblings = Array.from({ length: MAX_SIBLINGS }, (_, i) => own?.siblings[i]);

  return (
    <div className="party stack">
      <article className="invite-card" data-testid="invite-card">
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
      </article>

      {sp.ok && chosen && (
        <p className="alert ok" role="status" data-testid="party-thanks"><CheckCircle2 className="i" size={17} aria-hidden />
          {sp.ok === 'yes' ? t(lang, 'partyThanksYes', { name: chosen.child }) : t(lang, 'partyThanksNo')} {t(lang, 'partyChange')}</p>
      )}

      <section className="panel" id="reply" data-testid="party-form">
        <h2>{t(lang, 'partyReply')}</h2>
        {sp.err && ERRORS[sp.err] && <p className="alert danger" role="alert" data-testid="party-error">{t(lang, ERRORS[sp.err])}</p>}
        <form method="post" action={`/api/party/${p.id}/answer`} className="form">
          <input type="hidden" name="lang" value={lang} />
          <div className="field">
            <label htmlFor="pg">{t(lang, 'partyChild')}</label>
            <select id="pg" name="guest" defaultValue={chosen?.id ?? ''} required data-testid="party-child">
              <option value="" disabled>{t(lang, 'partyPickChild')}</option>
              {p.guests.map((g) => <option key={g.id} value={g.id}>{g.child}</option>)}
              <option value="new">{t(lang, 'partyNotListed')}</option>
            </select>
          </div>
          <div className="field party-new">
            <label htmlFor="pn">{t(lang, 'partyNewChild')}</label>
            <input id="pn" name="newChild" type="text" maxLength={30} autoComplete="off" data-testid="party-new-child" />
          </div>
          <fieldset className="checks party-status">
            <legend>{t(lang, 'partyComing')}</legend>
            <label><input type="radio" name="status" value="yes" defaultChecked={own?.status === 'yes'} required />{t(lang, 'partyYes')}</label>
            <label><input type="radio" name="status" value="no" defaultChecked={own?.status === 'no'} />{t(lang, 'partyNo')}</label>
          </fieldset>
          <div className="field party-food">
            <label htmlFor="pf"><Utensils className="i" size={15} aria-hidden /> {t(lang, 'partyFood')}</label>
            <select id="pf" name="food" defaultValue={own?.food ?? ''} data-testid="party-food">
              <option value="">{t(lang, 'partyPickFood')}</option>
              {p.menu.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <details className="party-more" open={!!own?.siblings.length}>
            <summary>{t(lang, 'partySiblings')}</summary>
            {siblings.map((s, i) => (
              <div className="row party-sibling" key={i}>
                <input type="text" name="sibName" maxLength={30} defaultValue={s?.name ?? ''} aria-label={`${t(lang, 'partySiblingName')} ${i + 1}`} placeholder={t(lang, 'partySiblingName')} data-testid="party-sibling-name" />
                <select name="sibFood" defaultValue={s?.food ?? ''} aria-label={`${t(lang, 'partyFood')} ${i + 1}`} data-testid="party-sibling-food">
                  <option value="">{t(lang, 'partyPickFood')}</option>
                  {p.menu.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            ))}
          </details>
          <div className="row party-pair">
            <div className="field"><label htmlFor="pa">{t(lang, 'partyAdults')}</label>
              <input id="pa" name="adults" type="number" min={0} max={4} defaultValue={own?.adults ?? 0} inputMode="numeric" /></div>
            <div className="field"><label htmlFor="pp">{t(lang, 'partyParent')}</label>
              <input id="pp" name="parent" type="text" maxLength={30} defaultValue={own?.parent ?? ''} autoComplete="given-name" /></div>
          </div>
          <div className="field">
            <label htmlFor="pnote">{t(lang, 'partyNote')}</label>
            <textarea id="pnote" name="note" rows={2} maxLength={300} defaultValue={own?.note ?? ''} data-testid="party-note" />
            <span className="help">{t(lang, 'partyNoteHelp')}</span>
          </div>
          <button className="btn" type="submit" data-testid="party-send"><Send className="i" size={17} aria-hidden />{t(lang, 'partySend')}</button>
        </form>
      </section>

      <section className="panel" data-testid="party-guests">
        <div className="tabs-row"><h2>{t(lang, 'partyGuests')}</h2>
          <span className="pill" data-testid="party-counts" data-yes={c.yes} data-no={c.no} data-pending={c.pending}>{t(lang, 'partyCounts', c as unknown as Record<string, number>)}</span></div>
        <ul className="people party-people">
          {p.guests.map((g) => (
            <li key={g.id} data-testid="party-guest" data-child={g.child} data-status={g.status} data-food={g.food ?? ''}>
              <span className="person"><span className="avatar" aria-hidden>{g.child.slice(0, 1).toUpperCase()}</span>
                <span><strong>{g.child}</strong>{g.status === 'yes' && g.siblings.length > 0 && (
                  <span className="party-sibs" data-testid="party-siblings"> {t(lang, 'partyWith', { name: g.siblings.map((s) => `${s.name} (${s.food})`).join(', ') })}</span>)}</span></span>
              <span className={`party-status-chip s-${g.status}`}>{status[g.status]}{g.status === 'yes' && g.food ? ` · ${g.food}` : ''}</span>
            </li>
          ))}
        </ul>
        {c.kids > 0 && <p className="note">{t(lang, 'partyKids', { n: c.kids })}</p>}
        {totals.length > 0 && (
          <div className="party-totals" data-testid="party-food-totals">
            <h3>{t(lang, 'partyFoodTotals')}</h3>
            <ul>{totals.map((x) => <li key={x.food} data-testid="party-food-total" data-food={x.food} data-n={x.n}><span>{x.food}</span><strong>{x.n}</strong></li>)}</ul>
          </div>
        )}
      </section>
      <p className="note">{t(lang, 'partyPrivacy', { days })}</p>
    </div>
  );
}
