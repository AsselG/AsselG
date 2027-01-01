import { CheckCircle2, MessageCircleQuestion, Send } from 'lucide-react';
import { t } from '@/lib/i18n';
import type { Question } from '@/lib/party-logic';
import type { Lang } from '@/lib/types';

/** Ask the host. `questions`: only the ones everyone may see. */
export default function Questions({ partyId, lang, questions, asked, error }: { partyId: string; lang: Lang; questions: Question[]; asked: boolean; error?: string }) {
  return (
    <section className="panel party-qa" id="qa" data-testid="party-qa">
      <h2><MessageCircleQuestion className="i" size={18} aria-hidden /> {t(lang, 'partyQA')}</h2>
      {questions.length > 0 && (
        <ul className="qa-list">{questions.map((q) => (
          <li key={q.id} data-testid="party-qa-item"><p className="qa-q">{q.text}</p><p className="qa-a" data-testid="qa-answer">{q.answer}</p></li>
        ))}</ul>
      )}
      {asked && <p className="alert ok" role="status" data-testid="party-asked"><CheckCircle2 className="i" size={17} aria-hidden />{t(lang, 'partyAsked')}</p>}
      {error && <p className="alert danger" role="alert">{t(lang, error === 'full' ? 'partyErrAskFull' : 'partyErrAsk')}</p>}
      <form method="post" action={`/api/party/${partyId}/ask`} className="form">
        <input type="hidden" name="lang" value={lang} />
        <div className="field"><label htmlFor="pq">{t(lang, 'partyAsk')}</label><textarea id="pq" name="question" rows={2} maxLength={300} required /><span className="help">{t(lang, 'partyAskHelp')}</span></div>
        <div className="row party-pair">
          <div className="field"><label htmlFor="pqn">{t(lang, 'partyAskName')}</label><input id="pqn" name="name" type="text" maxLength={30} autoComplete="given-name" /></div>
        </div>
        <button className="btn secondary" type="submit"><Send className="i" size={16} aria-hidden />{t(lang, 'partyAskBtn')}</button>
      </form>
    </section>
  );
}
