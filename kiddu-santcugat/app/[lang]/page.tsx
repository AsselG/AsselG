import { notFound } from 'next/navigation';
import { isLang, DICTS } from '@/lib/i18n';
import { loadCatalogue } from '@/lib/catalogue';
import { areaConfig, siteConfig } from '@/lib/config';
import { parseFilters, visibleItems } from '@/lib/filters';
import { filterContext, rainProbabilityToday } from '@/lib/server-context';
import { toCard } from '@/lib/view';
import { plansForProfile } from '@/lib/social';
import { currentProfile } from '@/lib/session';
import { goingCount } from '@/lib/social-logic';
import { dayLabel } from '@/lib/format';
import { dateOf } from '@/lib/time';
import { t, tn } from '@/lib/i18n';
import type { Metadata } from 'next';
import HomeClient from '@/components/HomeClient';
import Intro from '@/components/Intro';
import { INTRO } from '@/lib/intro-text';
import { origin } from '@/lib/session';
import { myPartyIds } from '@/lib/party-host';
import { getParty } from '@/lib/party';
import { counts, partyTitle } from '@/lib/party-logic';

export const dynamic = 'force-dynamic';

/** What WhatsApp shows when someone shares the home page. */
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  if (!isLang(lang)) return {};
  const d = INTRO[lang], title = `Kiddu: ${d.title} ${d.titleAccent}`;
  return {
    title, description: d.lead, metadataBase: new URL(await origin()),
    openGraph: { title, description: d.lead, type: 'website', images: [{ url: `/og-${lang}.png`, width: 1200, height: 630 }] },
  };
}

export default async function Home({
  params, searchParams,
}: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const site = siteConfig();
  const area = areaConfig();
  const ctx = await filterContext();
  const query = await searchParams;
  const filters = parseFilters(query, site.themes);
  const catalogue = await loadCatalogue();
  const cards = visibleItems(catalogue.items, filters, ctx).map((v) => toCard(v, lang, ctx.now));
  const rain = await rainProbabilityToday(ctx.center);
  const rainy = rain != null && rain >= site.weather.rainy_day_chip_min_rain_probability;

  // Private plans this family may see. Only plans at a catalogue place get a map pin; homes never do.
  const me = await currentProfile();
  const mine = me ? (await plansForProfile(me, ctx.now)).map(({ plan, role }) => {
    const item = plan.itemId ? catalogue.items.find((i) => i.id === plan.itemId && i.status === 'published') : undefined;
    const name = plan.organiserName;
    return {
      id: plan.id, title: plan.title, lat: item?.lat ?? null, lng: item?.lng ?? null,
      when: `${dayLabel(dateOf(plan.start), lang)}, ${plan.start.slice(11)}`,
      going: tn(lang, 'going', goingCount(plan)),
      role: role === 'organiser' ? t(lang, 'organisedByYou') : role === 'class' ? t(lang, 'classPlaydateBy', { name }) : t(lang, 'invitedBy', { name }),
    };
  }) : [];

  // Parties this phone hosts or answered (from its own cookies), soonest first.
  const events = (await Promise.all((await myPartyIds()).map(async ({ id, role }) => {
    const party = await getParty(id, ctx.now);
    if (!party) return null;
    const c = counts(party);
    return { id, role, title: partyTitle(party, lang), venue: party.venue, start: party.start,
      when: `${dayLabel(dateOf(party.start), lang)}, ${party.start.slice(11)}`,
      summary: t(lang, 'partyCounts', { yes: c.yes, no: c.no, pending: c.pending }) };
  }))).filter((e): e is NonNullable<typeof e> => !!e).sort((a, b) => a.start.localeCompare(b.start));

  // New here: no family or event on this phone, and not in the middle of filtering the map.
  const intro = !me && !events.length && !Object.keys(query).length;

  return (
    <>
    {intro && <Intro lang={lang} days={site.parties?.delete_days_after_party ?? 14} />}
    <HomeClient
      intro={intro}
      events={events}
      lang={lang}
      dict={DICTS[lang]}
      areaName={area.name}
      center={ctx.center}
      radiusKm={ctx.radiusKm}
      themes={site.themes}
      filters={filters}
      cards={cards}
      rainy={rainy}
      demo={!!catalogue.meta.demo}
      plans={mine}
    />
    </>
  );
}
