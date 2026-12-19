export default function AdminNav({ lang, active, pending }: { lang: string; active: 'dashboard' | 'queue' | 'items' | 'runs' | 'parties'; pending?: number }) {
  const link = (k: typeof active, href: string, label: string) => (
    <a key={k} href={`/${lang}/admin${href}`} aria-current={active === k ? 'page' : undefined}>{label}</a>
  );
  return (
    <div className="tabs-row" style={{ marginBottom: 4, minWidth: 0 }}>
      <nav className="adminnav" aria-label="Admin">
        {link('dashboard', '', 'Dashboard')}
        {link('queue', '/queue', `Review queue${pending != null ? ` (${pending})` : ''}`)}
        {link('items', '/items', 'Published')}
        {link('runs', '/runs', 'Runs')}
        {link('parties', '/parties', 'Parties')}
      </nav>
      <form method="post" action="/api/admin/logout"><input type="hidden" name="lang" value={lang} /><button className="btn secondary small" type="submit">Log out</button></form>
    </div>
  );
}
