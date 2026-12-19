/** Shown for unknown, private or expired pages (for example a party link after its data was deleted). No params here, so all three languages. */
export default function NotFound() {
  return (
    <div className="stack" style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }} data-testid="not-found">
      <h1>Page not found</h1>
      <p className="note" lang="ca">Pàgina no trobada. Potser l’enllaç ha caducat.</p>
      <p className="note" lang="es">Página no encontrada. Puede que el enlace haya caducado.</p>
      <p className="note">The link may have expired.</p>
      <p><a className="btn secondary" href="/">Kiddu</a></p>
    </div>
  );
}
