import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '../globals.css';
import type { Metadata, Viewport } from 'next';
import { wordmark } from '@/lib/logo';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { isLang, t } from '@/lib/i18n';
import { currentProfile } from '@/lib/session';
import LangSwitch from '@/components/LangSwitch';
import MainNav from '@/components/MainNav';

export const metadata: Metadata = { title: 'Kiddu Sant Cugat', description: 'Things to do with kids in Sant Cugat and around', icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f3f4fb' }, { media: '(prefers-color-scheme: dark)', color: '#070a16' }] };

export default async function LangLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const me = await currentProfile();
  const gid = me?.groupIds[0];
  return (
    <html lang={lang}>
      <body>
        <header className="topbar">
          <div className="topbar-inner">
            <a className="brand" href={`/${lang}`} aria-label="KiDDU" dangerouslySetInnerHTML={{ __html: wordmark() }} />
            <MainNav lang={lang} classHref={gid ? `/${lang}/class/${gid}` : `/${lang}/class`} labels={{ explore: t(lang, 'navExplore'), casals: t(lang, 'navCasals'), cls: t(lang, 'navClass'), family: t(lang, 'navFamily') }} />
            <Suspense fallback={null}><LangSwitch current={lang} /></Suspense>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <footer>
          <div>{t(lang, 'mission')}</div>
          <div><strong>{t(lang, 'madeBy')}</strong></div>
          <div data-testid="privacy">{t(lang, 'privacy')}</div>
          <div><a className="link" href={`/${lang}/privacy`}>{t(lang, 'privacyLink')}</a></div>
        </footer>
      </body>
    </html>
  );
}
