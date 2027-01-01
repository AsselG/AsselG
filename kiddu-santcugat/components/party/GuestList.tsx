import { t, tn } from '@/lib/i18n';
import { counts, foodTotals, type Party } from '@/lib/party-logic';
import type { Lang } from '@/lib/types';

/** Who comes and what they eat, for everyone with the link. Never notes, parents' names or adults: only the host page shows those. */
export default function GuestList({ p, lang }: { p: Party; lang: Lang }) {
  const c = counts(p), totals = foodTotals(p), hasMenu = p.menu.length > 0;
  const status = { yes: t(lang, 'partyStatusYes'), no: t(lang, 'partyStatusNo'), pending: t(lang, 'partyStatusPending') };
  return (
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
  );
}
