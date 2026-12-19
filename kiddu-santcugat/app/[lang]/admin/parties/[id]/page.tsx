import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ExternalLink, MessageCircle } from 'lucide-react';
import { isLang } from '@/lib/i18n';
import { requireAdmin } from '@/lib/admin';
import { longDate } from '@/lib/format';
import { getParty } from '@/lib/party';
import { counts, foodTotals, partyTitle } from '@/lib/party-logic';
import { now as clock } from '@/lib/server-context';
import { origin } from '@/lib/session';
import AdminNav from '@/components/AdminNav';
import PartyFields from '@/components/PartyFields';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin · party', robots: { index: false, follow: false } };

const LANG_WORD = { ca: 'Català', es: 'Español', en: 'English' } as const;

export default async function PartyHost({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  await requireAdmin();
  const sp = await searchParams;
  const p = await getParty(id, await clock());
  if (!p) notFound();
  const base = await origin();
  const guestLang = (['ca', 'es', 'en'] as const).includes(sp.gl as 'ca') ? (sp.gl as 'ca' | 'es' | 'en') : 'ca';
  const link = `${base}/${guestLang}/party/${p.id}`;
  const msg = `${partyTitle(p, guestLang)} 🎉\n${longDate(p.start.slice(0, 10), guestLang)} · ${p.start.slice(11)} · ${p.venue}\n${link}`;
  const c = counts(p);
  const hidden = (action: string, extra: Record<string, string> = {}) => (<>
    <input type="hidden" name="lang" value={lang} /><input type="hidden" name="id" value={p.id} /><input type="hidden" name="action" value={action} />
    {Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>);

  return (
    <div className="stack" data-testid="party-host">
      <div className="page-head"><h1>{partyTitle(p, 'en')}</h1><p>{p.start.replace('T', ' ')} · {p.venue}</p></div>
      <AdminNav lang={lang} active="parties" />
      {sp.saved && <p className="alert ok" role="status">Saved.</p>}
      {sp.error && <p className="alert danger" role="alert" data-testid="party-admin-error">Check the fields: name, a valid date and time, the place and at least one food choice are needed.</p>}

      <section className="panel" data-testid="party-share">
        <h2>Share with families</h2>
        <p className="note" style={{ marginTop: 0 }}>Guest page language: {(['ca', 'es', 'en'] as const).map((l, i) => <span key={l}>{i > 0 && ' · '}{l === guestLang ? <strong>{LANG_WORD[l]}</strong> : <a href={`?gl=${l}`}>{LANG_WORD[l]}</a>}</span>)}. Parents can switch language on the page.</p>
        <div className="copybox"><input type="text" readOnly aria-label="Party link" value={link} data-testid="party-link" /><a className="btn secondary small" href={link} target="_blank" rel="noopener"><ExternalLink className="i" size={15} aria-hidden />Open</a></div>
        <div className="field" style={{ marginTop: 12 }}><label htmlFor="wa">WhatsApp message</label><textarea id="wa" readOnly rows={4} value={msg} data-testid="party-whatsapp-text" /></div>
        <p style={{ marginTop: 10 }}><a className="btn" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener" data-testid="party-whatsapp"><MessageCircle className="i" size={17} aria-hidden />Send on WhatsApp</a></p>
      </section>

      <section className="panel" data-testid="party-answers">
        <h2>Answers · {c.yes} coming, {c.no} not coming, {c.pending} waiting</h2>
        <p className="note" style={{ marginTop: 0 }}>{c.kids} children and {c.adults} adults in total. Food: {foodTotals(p).map((f) => `${f.food} ${f.n}`).join(' · ') || 'no answers yet'}.</p>
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>Child</th><th>Answer</th><th>Food</th><th>Also coming</th><th>Adults</th><th></th></tr></thead>
          <tbody>
            {p.guests.map((g) => (
              <tr key={g.id} data-testid="host-guest" data-child={g.child}>
                <td><strong>{g.child}</strong>{g.addedByGuest && <span className="note" style={{ display: 'block', margin: 0 }}>added by a parent</span>}{g.parent && <span className="note" style={{ display: 'block', margin: 0 }}>answered by {g.parent}</span>}
                  {g.note && <span className="host-note" data-testid="host-note">{g.note}</span>}</td>
                <td>{g.status === 'yes' ? 'Coming' : g.status === 'no' ? 'Not coming' : 'No answer yet'}</td>
                <td>{g.food ?? ''}</td>
                <td>{g.siblings.map((s) => `${s.name} (${s.food})`).join(', ')}</td>
                <td>{g.status === 'yes' ? g.adults : ''}</td>
                <td><details className="host-remove"><summary>Remove</summary>
                  <form method="post" action="/api/admin/party">{hidden('removeGuest', { guest: g.id })}<button className="btn danger small" type="submit">Remove {g.child} and the answer</button></form></details></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <form method="post" action="/api/admin/party" className="form" style={{ marginTop: 14 }}>
          {hidden('addGuests')}
          <div className="field"><label htmlFor="children">Add invited children (one per line)</label><textarea id="children" name="children" rows={3} required /></div>
          <button className="btn secondary" type="submit">Add to the list</button>
        </form>
      </section>

      <section className="panel">
        <h2>Party details</h2>
        <form method="post" action="/api/admin/party" className="form">
          {hidden('update')}
          <PartyFields p={p} />
          <button className="btn" type="submit">Save details</button>
        </form>
      </section>

      <section className="panel">
        <h2>Delete</h2>
        <p className="note" style={{ marginTop: 0 }}>The party and every answer are deleted automatically 14 days after the party. Delete now to remove them earlier.</p>
        <form method="post" action="/api/admin/party">{hidden('delete')}<button className="btn danger" type="submit">Delete party and answers</button></form>
      </section>
    </div>
  );
}
