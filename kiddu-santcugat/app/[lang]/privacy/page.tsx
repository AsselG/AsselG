import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang, t } from '@/lib/i18n';
import { siteConfig } from '@/lib/config';
import { partyDaysKept } from '@/lib/party';
import { COOKIE_DAYS } from '@/lib/http';
import { PRIVACY } from '@/lib/privacy-text';

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? { title: `${t(lang, 'privacyLink')} · Kiddu` } : {};
}

export default async function Privacy({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const site = siteConfig();
  const d = PRIVACY[lang]({ party: partyDaysKept(), plan: site.plans.delete_days_after_plan, cookie: COOKIE_DAYS });
  const contact = site.privacy?.contact;
  return (
    <div className="stack create" data-testid="privacy-page">
      <div className="page-head"><h1>{d.title}</h1><p>{d.intro}</p></div>
      {d.uses.map((u) => (
        <section key={u.id} className="panel privacy-use" data-testid={`privacy-${u.id}`}>
          <h2>{u.title}</h2>
          <dl>
            <dt>{d.keep}</dt><dd>{u.keep}</dd>
            <dt>{d.who}</dt><dd>{u.who}</dd>
            <dt>{d.gone}</dt><dd data-testid="privacy-deleted">{u.gone}</dd>
          </dl>
        </section>
      ))}
      {d.more.map((m) => (
        <section key={m.title} className="panel privacy-more"><h2>{m.title}</h2>{m.text.map((x) => <p key={x}>{x}</p>)}</section>
      ))}
      <section className="panel privacy-more" data-testid="privacy-choices"><h2>{d.contactTitle}</h2><p>{contact ? d.contact(contact) : d.noContact}</p><p>{d.rights}</p></section>
      <p className="note">{d.updated}</p>
    </div>
  );
}
