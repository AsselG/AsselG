import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang, t, type Key } from '@/lib/i18n';
import { siteConfig } from '@/lib/config';
import BirthdayBuilder from '@/components/BirthdayBuilder';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const KEYS = ['bdWho', 'bdChild', 'bdAge', 'bdWhen', 'bdDate', 'bdStart', 'bdEnd', 'bdWhere', 'bdPlace', 'bdAddress', 'bdFood', 'bdMenu', 'bdMenuHelp',
  'bdGuests', 'bdGuestList', 'bdGuestHelp', 'bdExtra', 'bdMessage', 'bdMessagePh', 'bdRsvp', 'bdHost', 'bdCreate', 'bdMissing',
  'imgStep', 'imgLabel', 'imgHelp', 'imgOnly', 'imgRemove'] as const satisfies readonly Key[];
const ERR: Record<string, Key> = { limit: 'bdTooMany', closed: 'bdTooMany', fields: 'bdErr', image: 'imgOnly', imagesize: 'imgTooBig' };

export default async function NewBirthday({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const err = (await searchParams).err;
  // {fields} is filled in the browser, so keep the placeholder
  const L = Object.fromEntries(KEYS.map((k) => [k, t(lang, k, { fields: '{fields}' })])) as Record<(typeof KEYS)[number], string>;
  return (
    <div className="stack create">
      <div className="page-head"><a className="back" href={`/${lang}/create`}>← {t(lang, 'evCreate')}</a><h1>{t(lang, 'evBirthday')}</h1><p>{t(lang, 'bdIntro')}</p></div>
      {err && ERR[err] && <p className="alert danger" role="alert">{t(lang, ERR[err])}</p>}
      <BirthdayBuilder lang={lang} L={L} />
      <p className="note">{t(lang, 'bdPrivacy', { days: siteConfig().parties?.delete_days_after_party ?? 14 })}</p>
    </div>
  );
}
