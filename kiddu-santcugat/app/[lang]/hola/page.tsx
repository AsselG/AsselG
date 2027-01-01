import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowRight, Share2 } from 'lucide-react';
import DemoFilm from '@/components/DemoFilm';
import { ADVERT } from '@/lib/advert-text';
import { loadCatalogue } from '@/lib/catalogue';
import { siteConfig } from '@/lib/config';
import { parseFilters, visibleItems } from '@/lib/filters';
import { isLang } from '@/lib/i18n';
import { friend } from '@/lib/logo';
import { filterContext } from '@/lib/server-context';
import { origin } from '@/lib/session';
import { toCard } from '@/lib/view';
import './hola.css';

export const dynamic = 'force-dynamic';

const SHOWN = 4;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const d = ADVERT[lang], title = `${d.ask.join(' ')} KiDDU · Sant Cugat`;
  return {
    title, description: d.lead, metadataBase: new URL(await origin()),
    openGraph: { title, description: d.lead, type: 'website', images: [{ url: `/hola/share-${lang}.png`, width: 1200, height: 630 }] },
  };
}

/** The page parents send to other parents. What is on comes from the map itself, so it is never out of date. */
export default async function Hola({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const d = ADVERT[lang], site = siteConfig(), ctx = await filterContext(), { items } = await loadCatalogue();
  const weekend = visibleItems(items, parseFilters({ when: 'weekend' }, site.themes), ctx).length;
  const seen = new Set<string>();
  const next = visibleItems(items, parseFilters({}, site.themes), ctx)
    .filter((v) => v.item.type === 'event' && v.item.start && v.item.start >= ctx.now)
    .sort((a, b) => a.item.start!.localeCompare(b.item.start!)).map((v) => toCard(v, lang, ctx.now))
    .filter((c) => !seen.has(c.title) && seen.add(c.title)).slice(0, SHOWN);
  const map = `/${lang}?when=weekend`, page = `${await origin()}/${lang}/hola`;
  const face = (fill: string, ink: string, look: number) => ({ dangerouslySetInnerHTML: { __html: friend(fill, ink, look) } });

  return (
    <div className="hola" data-testid="hola">
      <section className="hola-hero">
        <div>
          <div className="hola-say"><h1 style={{ '--n': Math.max(...d.ask.map((l) => l.length)) } as React.CSSProperties}>{d.ask[0]}<br />{d.ask[1]}</h1></div>
          <span className="hola-kid" {...face('#67e8f9', '#0d1124', 1)} />
          <p className="hola-lead">{d.lead}</p>
          <p><a className="hola-btn" href={map} data-testid="hola-open">{d.open}<ArrowRight size={22} aria-hidden /></a></p>
          <p className="hola-small">{d.free}</p>
        </div>
        <DemoFilm src={`/hola/kiddu-${lang}.mp4`} poster={`/hola/poster-${lang}.webp`} play={d.play} pause={d.pause} about={d.film} />
      </section>

      {(weekend > 0 || next.length > 0) && (
        <section className="hola-now">
          <div><h2>{d.now}</h2>{weekend > 0 && <p className="hola-count" data-testid="hola-count">{d.nowText(weekend)}</p>}<p><a className="hola-btn ink" href={map}>{d.all}<ArrowRight size={20} aria-hidden /></a></p></div>
          {next.length > 0 && (
            <ul aria-label={d.next}>
              {next.map((c) => <li key={c.id}><a href={`/${lang}/item/${c.id}`} data-testid="hola-event"><span>{c.when}</span><strong>{c.title}</strong></a></li>)}
            </ul>
          )}
        </section>
      )}

      <div className="hola-two">
        <section className="hola-plan"><h2>{d.plan}</h2><p>{d.planText}</p><img src={`/hola/plan-${lang}.webp`} alt={d.planAlt} width={1074} height={936} loading="lazy" /></section>
        <section className="hola-party"><h2>{d.party}</h2><p>{d.partyText}</p><p><a href={`/${lang}/create/birthday`}>{d.partyLink}</a></p><img src={`/hola/party-${lang}.webp`} alt={d.partyAlt} width={1074} height={1020} loading="lazy" /></section>
      </div>

      <section className="hola-pass">
        <div className="hola-pair"><span {...face('#fff', '#3f31c4', 1)} /><span {...face('#67e8f9', '#0d1124', -1)} /></div>
        <div>
          <h2>{d.pass}</h2><p>{d.passText}</p>
          <p><a className="hola-btn" href={`https://wa.me/?text=${encodeURIComponent(`${d.message} ${page}`)}`} target="_blank" rel="noopener" data-testid="hola-share"><Share2 size={20} aria-hidden />{d.share}</a></p>
          <p className="hola-small">{d.made}</p>
        </div>
      </section>
    </div>
  );
}
