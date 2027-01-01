import { Send, Utensils } from 'lucide-react';
import AnswerCheck from '@/components/AnswerCheck';
import { t } from '@/lib/i18n';
import { MAX_SIBLINGS, type Party, type ReplyForm } from '@/lib/party-logic';
import type { Lang } from '@/lib/types';

const ERRORS = { food: 'partyErrFood', child: 'partyErrChild', sibling: 'partyErrSibling', status: 'partyErrStatus', name: 'partyErrName', many: 'partyErrMany' } as const;
type Problem = keyof typeof ERRORS;

/** A family's answer. It only knows what `form` lets it show (contexts/party/domain/reply-form.ts). `error`: from the address. */
export default function AnswerForm({ p, lang, form, error, noteRemoved }: { p: Party; lang: Lang; form: ReplyForm; error?: string; noteRemoved: boolean }) {
  const { shown } = form;
  const err = error && Object.hasOwn(ERRORS, error) ? (error as Problem) : undefined;
  const messages = Object.fromEntries(Object.entries(ERRORS).map(([k, v]) => [k, t(lang, v)])) as Record<Problem, string>;
  const siblings = Array.from({ length: MAX_SIBLINGS }, (_, i) => shown?.siblings[i]);
  const hasMenu = p.menu.length > 0;
  return (
    <section className="panel" id="reply" data-testid="party-form">
      <h2>{t(lang, 'partyReply')}</h2>
      <AnswerCheck formId="party-answer" initial={err} messages={messages} notSent={t(lang, 'partyNotSent')} filledFor={shown?.id} />
      <form method="post" action={`/api/party/${p.id}/answer`} id="party-answer" className="form">
        <input type="hidden" name="lang" value={lang} />
        <div className="field">
          <label htmlFor="pg">{t(lang, 'partyChild')}</label>
          <select id="pg" name="guest" defaultValue={form.child?.id ?? ''} required data-testid="party-child">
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
          {form.own && !err && !noteRemoved && <span className="help" data-testid="party-note-kept">{t(lang, 'partyNoteKept')}</span>}
          {form.own && <label className="check-line"><input type="checkbox" name="clearNote" value="1" data-testid="party-note-clear" /> {t(lang, 'partyNoteClear')}</label>}
        </div>
        <button className="btn" type="submit" data-testid="party-send"><Send className="i" size={17} aria-hidden />{t(lang, 'partySend')}</button>
      </form>
    </section>
  );
}
