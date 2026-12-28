import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { BellRing, CalendarDays, CalendarPlus, CheckCircle2, Clock, MapPin, Megaphone, MessageCircleQuestion, PartyPopper, Send, Settings2, Utensils } from 'lucide-react';
import { isLang, t, tn } from '@/lib/i18n';
import { fullDate, longDate } from '@/lib/format';
import { now as clock } from '@/lib/server-context';
import { getParty, questions } from '@/lib/party';
import AnswerCheck from '@/components/AnswerCheck';
import { answeredLast, canManage, guestCookie } from '@/lib/party-host';
import { origin } from '@/lib/session';
import { changedSince, counts, foodTotals, mapLink, MAX_SIBLINGS, partyTitle, publicQuestions } from '@/lib/party-logic';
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
  // Link previews (WhatsApp, Messages…) need an absolute address for the picture.
  const images = p.image ? [{ url: `${await origin()}/api/party/${p.id}/image/${p.image.id}` }] : undefined;
  return { title, description, robots, openGraph: { title, description, images }, twitter: { card: images ? 'summary_large_image' : 'summary', title, description, images } };
}

const ERRORS = { food: 'partyErrFood', child: 'partyErrChild', sibling: 'partyErrSibling', status: 'partyErrStatus', name: 'partyErrName', many: 'partyErrMany' } as const;
type Problem = keyof typeof ERRORS;

export default async function PartyPage({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  const sp = await searchParams;
  const p = await getParty(id, await clock());
  if (!p) notFound();

  // This device answered before: pre-select that child and fill in its answer. NEVER the note or the parent's name:
  // anyone with the link gets a valid cookie for any child just by answering for it, so only the host page shows those.
  const cookie = (await cookies()).get(guestCookie(p.id))?.value;
  const mine = await answeredLast(p.id, cookie); // and nobody else answered for that child since
  const claimed = cookie?.split('.')[0]; // also cookies from before signing: only for things that are not private
  const chosenId = sp.g ?? claimed;
  const chosen = p.guests.find((g) => g.id === chosenId);
  const own = chosen && mine(chosen) ? chosen : undefined;
  // The food and the brothers and sisters are in the public list below, so the form may show them to anyone.
  const shown = chosen && chosen.status !== 'pending' ? chosen : undefined;
  const justSent = Math.abs(Date.now() - Number(sp.t)) < 120_000;
  const err = sp.err && Object.hasOwn(ERRORS, sp.err) ? (sp.err as Problem) : undefined;
  const messages = Object.fromEntries(Object.entries(ERRORS).map(([k, v]) => [k, t(lang, v)])) as Record<Problem, string>;
  const c = counts(p);
  const totals = foodTotals(p);
  const day = p.start.slice(0, 10);
  const time = `${p.start.slice(11)}${p.end ? `–${p.end}` : ''}`;
  const status = { yes: t(lang, 'partyStatusYes'), no: t(lang, 'partyStatusNo'), pending: t(lang, 'partyStatusPending') };
  const days = siteConfig().parties?.delete_days_after_party ?? 14;
  const siblings = Array.from({ length: MAX_SIBLINGS }, (_, i) => shown?.siblings[i]);
  const manage = await canManage(p);
  const qa = publicQuestions(await questions(p.id));
  const changed = changedSince(p, p.guests.find((g) => g.id === claimed)?.answeredMs);
  const changeText = changed.map((w) => w === 'date' ? t(lang, 'partyChangedDate', { v: longDate(day, lang) })
    : w === 'time' ? t(lang, 'partyChangedTime', { v: time }) : t(lang, 'partyChangedPlace', { v: p.venue })).join('; ');
  const webcal = `${(await origin()).replace(/^https?:/, 'webcal:')}/api/party/${p.id}/ics?lang=${lang}`;
  const hasMenu = p.menu.length > 0;

  return (
    <div className="party stack">
      {manage && <p className="manage-bar"><a className="btn secondary small" href={`/${lang}/party/${p.id}/host`} data-testid="party-manage"><Settings2 className="i" size={15} aria-hidden />{t(lang, 'partyManage')}</a></p>}
      {changed.length > 0 && (
        <p className="alert warn" role="status" data-testid="party-changed"><BellRing className="i" size={17} aria-hidden />{t(lang, 'partyChanged', { what: changeText })}</p>
      )}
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

      {(p.updates ?? []).length > 0 && (
        <section className="panel party-updates" data-testid="party-updates">
          <h2><Megaphone className="i" size={18} aria-hidden /> {t(lang, 'partyUpdates')}</h2>
          <ul>{(p.updates ?? []).map((u) => <li key={u.id} data-testid="party-update"><time>{u.at.slice(0, 10) === day ? u.at.slice(11) : fullDate(u.at.slice(0, 10), lang)}</time><p>{u.text}</p></li>)}</ul>
        </section>
      )}

      {sp.ok && chosen && (
        <p className="alert ok" role="status" data-testid="party-thanks"><CheckCircle2 className="i" size={17} aria-hidden />
          {sp.ok === 'yes' ? t(lang, 'partyThanksYes', { name: chosen.child }) : t(lang, 'partyThanksNo')} {t(lang, 'partyChange')}
          {(sp.note === 'removed' || sp.note === 'kept') && <strong data-testid="party-note-result"> {t(lang, sp.note === 'removed' ? 'partyNoteRemoved' : 'partyNoteStays')}</strong>}</p>
      )}

      {sp.ok && !chosen && justSent && (
        <p className="alert ok" role="status" data-testid="party-thanks"><CheckCircle2 className="i" size={17} aria-hidden />{t(lang, 'partyThanksPlain')}</p>
      )}

      <section className="panel" id="reply" data-testid="party-form">
        <h2>{t(lang, 'partyReply')}</h2>
        <AnswerCheck formId="party-answer" initial={err} messages={messages} notSent={t(lang, 'partyNotSent')} filledFor={shown?.id} />
        <form method="post" action={`/api/party/${p.id}/answer`} id="party-answer" className="form">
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
            <label><input type="radio" name="status" value="yes" defaultChecked={shown?.status === 'yes'} required />{t(lang, 'partyYes')}</label>
            <label><input type="radio" name="status" value="no" defaultChecked={shown?.status === 'no'} />{t(lang, 'partyNo')}</label>
          </fieldset>
          {hasMenu && <div className="field party-food">
            <label htmlFor="pf"><Utensils className="i" size={15} aria-hidden /> {t(lang, 'partyFood')}</label>
            <select id="pf" name="food" defaultValue={shown?.food ?? ''} data-testid="party-food">
              <option value="">{t(lang, 'partyPickFood')}</option>
              {p.menu.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>}
          <details className="party-more" open={!!shown?.siblings.length}>
            <summary>{t(lang, 'partySiblings')}</summary>
            {shown && <input type="hidden" name="seenFor" value={shown.id} />}
            {shown?.siblings.map((s) => <input key={s.name} type="hidden" name="seenSib" value={s.name} />)}
            {siblings.map((s, i) => (
              <div className="row party-sibling" key={i}>
                <input type="text" name="sibName" maxLength={30} defaultValue={s?.name ?? ''} aria-label={`${t(lang, 'partySiblingName')} ${i + 1}`} placeholder={t(lang, 'partySiblingName')} data-testid="party-sibling-name" />
                {hasMenu ? (
                  <select name="sibFood" defaultValue={s?.food ?? ''} aria-label={`${t(lang, 'partyFood')} ${i + 1}`} data-testid="party-sibling-food">
                    <option value="">{t(lang, 'partyPickFood')}</option>
                    {p.menu.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                ) : <input type="hidden" name="sibFood" value="" />}
              </div>
            ))}
          </details>
          <div className="row party-pair">
            <div className="field"><label htmlFor="pa">{t(lang, 'partyAdults')}</label>
              <input id="pa" name="adults" type="number" min={0} max={4} inputMode="numeric" aria-describedby="pa-help" />
              {/* Private: never filled in, not even for the phone that answered last (anyone can become that phone). */}
              <span className="help" id="pa-help" data-testid="party-adults-keep">{t(lang, 'partyAdultsKeep')}</span></div>
            <div className="field"><label htmlFor="pp">{t(lang, 'partyParent')}</label>
              <input id="pp" name="parent" type="text" maxLength={30} autoComplete="given-name" aria-describedby="pp-help" />
              <span className="help" id="pp-help" data-testid="party-name-help">{t(lang, 'partyParentHelp')}</span></div>
          </div>
          <div className="field">
            <label htmlFor="pnote">{t(lang, 'partyNote')}</label>
            <textarea id="pnote" name="note" rows={2} maxLength={300} data-testid="party-note" />
            <span className="help">{t(lang, 'partyNoteHelp')}</span>
            {own && !err && sp.note !== 'removed' && <span className="help" data-testid="party-note-kept">{t(lang, 'partyNoteKept')}</span>}
            {own && <label className="check-line"><input type="checkbox" name="clearNote" value="1" data-testid="party-note-clear" /> {t(lang, 'partyNoteClear')}</label>}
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
                  <span className="party-sibs" data-testid="party-siblings"> {t(lang, 'partyWith', { name: g.siblings.map((s) => (s.food ? `${s.name} (${s.food})` : s.name)).join(', ') })}</span>)}</span></span>
              <span className={`party-status-chip s-${g.status}`}>{status[g.status]}{g.status === 'yes' && g.food ? ` · ${g.food}` : ''}</span>
            </li>
          ))}
        </ul>
        {c.kids > 0 && <p className="note">{tn(lang, 'partyKids', c.kids)}</p>}
        {hasMenu && totals.length > 0 && (
          <div className="party-totals" data-testid="party-food-totals">
            <h3>{t(lang, 'partyFoodTotals')}</h3>
            <ul>{totals.map((x) => <li key={x.food} data-testid="party-food-total" data-food={x.food} data-n={x.n}><span>{x.food}</span><strong>{x.n}</strong></li>)}</ul>
          </div>
        )}
      </section>
      <section className="panel party-qa" id="qa" data-testid="party-qa">
        <h2><MessageCircleQuestion className="i" size={18} aria-hidden /> {t(lang, 'partyQA')}</h2>
        {qa.length > 0 && (
          <ul className="qa-list">{qa.map((q) => (
            <li key={q.id} data-testid="party-qa-item"><p className="qa-q">{q.text}</p><p className="qa-a" data-testid="qa-answer">{q.answer}</p></li>
          ))}</ul>
        )}
        {sp.asked && <p className="alert ok" role="status" data-testid="party-asked"><CheckCircle2 className="i" size={17} aria-hidden />{t(lang, 'partyAsked')}</p>}
        {sp.qerr && <p className="alert danger" role="alert">{t(lang, sp.qerr === 'full' ? 'partyErrAskFull' : 'partyErrAsk')}</p>}
        <form method="post" action={`/api/party/${p.id}/ask`} className="form">
          <input type="hidden" name="lang" value={lang} />
          <div className="field"><label htmlFor="pq">{t(lang, 'partyAsk')}</label><textarea id="pq" name="question" rows={2} maxLength={300} required /><span className="help">{t(lang, 'partyAskHelp')}</span></div>
          <div className="row party-pair">
            <div className="field"><label htmlFor="pqn">{t(lang, 'partyAskName')}</label><input id="pqn" name="name" type="text" maxLength={30} autoComplete="given-name" /></div>
          </div>
          <button className="btn secondary" type="submit"><Send className="i" size={16} aria-hidden />{t(lang, 'partyAskBtn')}</button>
        </form>
      </section>
      <p className="note">{t(lang, 'partyNoChat')} {t(lang, 'partyPrivacy', { days })}</p>
    </div>
  );
}
