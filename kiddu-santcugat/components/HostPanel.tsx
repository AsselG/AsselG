import { ExternalLink, Mail, MessageCircle } from 'lucide-react';
import { t } from '@/lib/i18n';
import type { Lang } from '@/lib/types';
import { longDate } from '@/lib/format';
import { counts, foodTotals, NOTES_LEFT_OUT, partyTitle, type Party, type Question } from '@/lib/party-logic';
import PartyFields from './PartyFields';
import ShareButtons from './ShareButtons';
import ImagePicker from './ImagePicker';

const LANG_WORD = { ca: 'Català', es: 'Español', en: 'English' } as const;

interface Props {
  p: Party; lang: Lang; questions: Question[]; origin: string; guestLang: Lang; days: number;
  mode: 'host' | 'admin'; hostLink?: string; flags: { saved?: boolean; error?: boolean; imageError?: string };
}

/** Everything the host manages: sharing, answers, updates, questions, details. Used by parents (host link) and editors. */
export default function HostPanel({ p, lang, questions, origin, guestLang, days, mode, hostLink, flags }: Props) {
  const link = `${origin}/${guestLang}/party/${p.id}`;
  const msg = `${partyTitle(p, guestLang)} 🎉\n${longDate(p.start.slice(0, 10), guestLang)} · ${p.start.slice(11)} · ${p.venue}\n${t(guestLang, 'hostReplyLine')}\n${link}`;
  const c = counts(p);
  const totals = foodTotals(p);
  const action = `/api/party/${p.id}/host`;
  const hidden = (a: string, extra: Record<string, string> = {}) => (<>
    <input type="hidden" name="lang" value={lang} /><input type="hidden" name="action" value={a} />
    {mode === 'admin' && <input type="hidden" name="back" value="admin" />}
    {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>);
  const open = questions.filter((q) => !q.answer);
  const status = { yes: t(lang, 'partyStatusYes'), no: t(lang, 'partyStatusNo'), pending: t(lang, 'partyStatusPending') };

  return (
    <>
      <section className="panel" data-testid="party-share">
        <h2>{t(lang, 'hostShare')}</h2>
        <p className="note" style={{ marginTop: 0 }}>{t(lang, 'hostGuestLang')} <span className="chips" style={{ display: 'inline-flex', marginTop: 6 }}>{(['ca', 'es', 'en'] as const).map((l) => <a key={l} className="chip toggle" href={`?gl=${l}`} aria-current={l === guestLang}>{LANG_WORD[l]}</a>)}</span></p>
        <div className="field">
          <label htmlFor="invite-link">{t(lang, 'hostInviteLink')}</label>
          <div className="copybox"><input id="invite-link" type="text" readOnly value={link} data-testid="party-link" /><a className="btn secondary small" href={link} target="_blank" rel="noopener"><ExternalLink className="i" size={15} aria-hidden />{t(lang, 'hostView')}</a></div>
        </div>
        <div className="field" style={{ marginTop: 12 }}><label htmlFor="wa">{t(lang, 'hostMessage')}</label><textarea id="wa" readOnly rows={4} value={msg} data-testid="party-whatsapp-text" /></div>
        <ShareButtons title={partyTitle(p, guestLang)} text={msg} url={link} labels={{ share: t(lang, 'hostShareBtn'), copy: t(lang, 'hostCopy'), copied: t(lang, 'hostCopied') }} />
        <p style={{ marginTop: 10 }}><a className="btn secondary" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener" data-testid="party-whatsapp"><MessageCircle className="i" size={17} aria-hidden />{t(lang, 'hostWhatsApp')}</a></p>
      </section>

      {hostLink && (
        <section className="panel host-key" data-testid="host-key">
          <h2>{t(lang, 'hostKeyTitle')}</h2>
          <p className="note" style={{ marginTop: 0 }}>{t(lang, 'hostKeyHelp')}</p>
          <input type="text" readOnly aria-label={t(lang, 'hostKeyTitle')} value={hostLink} data-testid="host-link" />
          <p style={{ marginTop: 10 }}><a className="btn secondary small" href={`mailto:?subject=${encodeURIComponent(partyTitle(p, lang))}&body=${encodeURIComponent(`${t(lang, 'hostKeyTitle')}: ${hostLink}`)}`}><Mail className="i" size={15} aria-hidden />{t(lang, 'hostEmailSelf')}</a></p>
        </section>
      )}

      <section className="panel" id="answers" data-testid="party-answers">
        <h2>{t(lang, 'hostAnswers')} · {t(lang, 'hostSummary', { yes: c.yes, no: c.no, pending: c.pending })}</h2>
        <p className="note" style={{ marginTop: 0 }}>{t(lang, 'hostTotals', { kids: c.kids, adults: c.adults })}{p.menu.length > 0 && ` ${t(lang, 'hostFoodLine', { food: totals.map((f) => `${f.food} ${f.n}`).join(' · ') || t(lang, 'hostNoAnswers') })}`}</p>
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>{t(lang, 'hostChild')}</th><th>{t(lang, 'hostAnswer')}</th>{p.menu.length > 0 && <th>{t(lang, 'hostFoodCol')}</th>}<th>{t(lang, 'hostAlso')}</th><th>{t(lang, 'hostAdultsCol')}</th><th></th></tr></thead>
          <tbody>
            {p.guests.map((g) => (
              <tr key={g.id} data-testid="host-guest" data-child={g.child}>
                <td><strong>{g.child}</strong>{g.addedByGuest && <span className="note" style={{ display: 'block', margin: 0 }}>{t(lang, 'hostAddedByParent')}</span>}{g.parent && <span className="note" style={{ display: 'block', margin: 0 }}>{t(lang, 'hostAnsweredBy', { name: g.parent })}</span>}
                  {g.note && <span className="host-note" data-testid="host-note">{g.note}</span>}{g.note?.includes(NOTES_LEFT_OUT) && <span className="note" style={{ display: 'block', margin: 0 }}>{t(lang, 'hostNotesLeftOut', { mark: NOTES_LEFT_OUT })}</span>}</td>
                <td>{status[g.status]}</td>
                {p.menu.length > 0 && <td>{g.food ?? ''}</td>}
                <td>{g.siblings.map((s) => (s.food ? `${s.name} (${s.food})` : s.name)).join(', ')}</td>
                <td>{g.status === 'yes' ? g.adults : ''}</td>
                <td><details className="host-remove"><summary>{t(lang, 'hostRemove')}</summary>
                  <form method="post" action={action}>{hidden('removeGuest', { guest: g.id })}<button className="btn danger small" type="submit">{t(lang, 'hostRemoveConfirm', { name: g.child })}</button></form></details></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <form method="post" action={action} className="form" style={{ marginTop: 14 }}>
          {hidden('addGuests')}
          <div className="field"><label htmlFor="children">{t(lang, 'hostAddGuests')}</label><textarea id="children" name="children" rows={3} required /></div>
          <button className="btn secondary" type="submit">{t(lang, 'hostAddBtn')}</button>
        </form>
      </section>

      <section className="panel" id="updates" data-testid="host-updates">
        <h2>{t(lang, 'hostUpdates')}</h2>
        <form method="post" action={action} className="form">
          {hidden('postUpdate')}
          <div className="field"><label htmlFor="upd">{t(lang, 'hostPostUpdate')}</label><textarea id="upd" name="text" rows={2} maxLength={500} required /><span className="help">{t(lang, 'hostUpdateHelp')}</span></div>
          <button className="btn" type="submit">{t(lang, 'hostPostBtn')}</button>
        </form>
        {(p.updates ?? []).length > 0 && (
          <ul className="people" style={{ marginTop: 14 }}>
            {(p.updates ?? []).map((u) => (
              <li key={u.id}><span><span className="note" style={{ display: 'block', margin: 0 }}>{u.at.replace('T', ' ')}</span>{u.text}</span>
                <form method="post" action={action}>{hidden('deleteUpdate', { update: u.id })}<button className="btn secondary small" type="submit">{t(lang, 'hostDelete')}</button></form></li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" id="questions" data-testid="host-questions">
        <h2>{t(lang, 'hostQuestions')}{open.length > 0 && <span className="pill" style={{ marginLeft: 8 }}>{open.length}</span>}</h2>
        {questions.length === 0 && <p className="note" style={{ marginTop: 0 }}>{t(lang, 'hostNoQuestions')}</p>}
        <ul className="host-qs">
          {questions.map((q) => (
            <li key={q.id} data-testid="host-question" data-answered={q.answer ? 'yes' : 'no'}>
              <p className="host-q"><strong>{q.text}</strong>{q.name && <span className="note" style={{ margin: '0 0 0 6px' }}>· {q.name}</span>}</p>
              <form method="post" action={action} className="form">
                {hidden('answerQuestion', { question: q.id })}
                <div className="field"><label className="sr-only" htmlFor={`qa-${q.id}`}>{t(lang, 'hostAnswerTo', { q: q.text })}</label>
                  <textarea id={`qa-${q.id}`} name="answer" rows={2} maxLength={500} required defaultValue={q.answer} /></div>
                <div className="row">
                  <button className="btn small" type="submit">{t(lang, 'hostPublish')}</button>
                  {q.answer && <span className="note" style={{ margin: 0 }}>{t(lang, 'hostPublic')}</span>}
                </div>
              </form>
              <form method="post" action={action} style={{ marginTop: 6 }}>{hidden('deleteQuestion', { question: q.id })}<button className="linkish" type="submit">{t(lang, 'hostDelete')}</button></form>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" id="image" data-testid="host-image">
        <h2>{t(lang, 'imgStep')}</h2>
        {flags.imageError && <p className="alert danger" role="alert">{t(lang, flags.imageError === 'imagesize' ? 'imgTooBig' : 'imgOnly')}</p>}
        {p.image && (
          <div className="host-image-now">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/party/${p.id}/image/${p.image.id}`} alt={t(lang, 'imgAlt', { title: partyTitle(p, lang) })} />
            <form method="post" action={action}>{hidden('removeImage')}<button className="btn secondary small" type="submit">{t(lang, 'imgRemove')}</button></form>
          </div>
        )}
        <form method="post" action={action} encType="multipart/form-data" className="form">
          {hidden('setImage')}
          <ImagePicker id="h-image" label={t(lang, 'imgLabel')} help={t(lang, 'imgHelp')} onlyPictures={t(lang, 'imgOnly')} removeLabel={t(lang, 'imgRemove')} />
          <button className="btn secondary" type="submit">{t(lang, 'imgSave')}</button>
        </form>
      </section>

      <section className="panel" id="details">
        <h2>{t(lang, 'hostDetails')}</h2>
        {flags.saved && <p className="alert ok" role="status">{t(lang, 'hostSaved')}</p>}
        {flags.error && <p className="alert danger" role="alert" data-testid="party-admin-error">{t(lang, 'hostFieldsErr')}</p>}
        <form method="post" action={action} className="form">
          {hidden('update')}
          <PartyFields p={p} lang={lang} menuRequired={mode === 'admin'} />
          <button className="btn" type="submit">{t(lang, 'hostSave')}</button>
        </form>
      </section>

      <section className="panel">
        <h2>{t(lang, 'hostDeleteTitle')}</h2>
        <p className="note" style={{ marginTop: 0 }}>{t(lang, 'hostDeleteHelp', { days })}</p>
        <details className="host-remove"><summary>{t(lang, 'hostDeleteBtn')}</summary>
          <form method="post" action={action}>{hidden('delete')}<button className="btn danger" type="submit">{t(lang, 'hostDeleteBtn')}</button></form></details>
      </section>
    </>
  );
}
