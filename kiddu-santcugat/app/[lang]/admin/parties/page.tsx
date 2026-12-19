import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang } from '@/lib/i18n';
import { requireAdmin } from '@/lib/admin';
import { listDrafts } from '@/lib/gathering';
import { listParties } from '@/lib/party';
import { counts } from '@/lib/party-logic';
import { now as clock } from '@/lib/server-context';
import AdminNav from '@/components/AdminNav';
import PartyFields from '@/components/PartyFields';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin · parties', robots: { index: false, follow: false } };

export default async function Parties({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  await requireAdmin();
  const sp = await searchParams;
  const [parties, pending] = await Promise.all([listParties(await clock()), listDrafts('pending')]);
  return (
    <div className="stack">
      <div className="page-head"><h1>Parties</h1><p>Birthday invitations with answers and food choices. Guests need no account: the link is the key.</p></div>
      <AdminNav lang={lang} active="parties" pending={pending.length} />
      {parties.length > 0 && (
        <ul className="people">
          {parties.map((p) => { const c = counts(p); return (
            <li key={p.id} data-testid="admin-party"><a href={`/${lang}/admin/parties/${p.id}`}><strong>{p.honoree}{p.age ? ` · ${p.age}` : ''}</strong></a>
              <span className="status">{p.start.replace('T', ' ')} · {p.venue} · {c.yes} coming, {c.pending} waiting</span></li>); })}
        </ul>
      )}
      <section className="panel">
        <h2>New party</h2>
        {sp.error && <p className="alert danger" role="alert" data-testid="party-admin-error">Check the fields: name, a valid date and time, the place and at least one food choice are needed.</p>}
        <form method="post" action="/api/admin/party" className="form">
          <input type="hidden" name="lang" value={lang} /><input type="hidden" name="action" value="create" />
          <PartyFields lang={lang} menuRequired />
          <div className="field"><label htmlFor="children">Invited children (optional now, one per line)</label><textarea id="children" name="children" rows={4} /></div>
          <button className="btn" type="submit">Create party</button>
        </form>
      </section>
    </div>
  );
}
