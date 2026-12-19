import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Briefcase, ChevronRight, PartyPopper } from 'lucide-react';
import { isLang, t } from '@/lib/i18n';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Step 1: what kind of event. Parents now; businesses later (same builder, other templates). */
export default async function Create({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <div className="stack create">
      <div className="page-head"><h1>{t(lang, 'evCreate')}</h1><p>{t(lang, 'evCreateIntro')}</p></div>
      <ul className="templates">
        <li data-testid="template-birthday">
          <a className="template" href={`/${lang}/create/birthday`}>
            <span className="template-icon t-party" aria-hidden><PartyPopper size={24} /></span>
            <span className="template-body"><strong>{t(lang, 'evBirthday')}</strong><span>{t(lang, 'evBirthdayDesc')}</span><span className="template-tag">{t(lang, 'evNoAccount')}</span></span>
            <ChevronRight className="i" size={20} aria-hidden />
          </a>
        </li>
        <li data-testid="template-business">
          <div className="template disabled" aria-disabled="true">
            <span className="template-icon t-biz" aria-hidden><Briefcase size={24} /></span>
            <span className="template-body"><strong>{t(lang, 'evBusiness')}</strong><span>{t(lang, 'evBusinessDesc')}</span></span>
            <span className="soon">{t(lang, 'evComingSoon')}</span>
          </div>
        </li>
      </ul>
    </div>
  );
}
