/** An event or place that was taken off: cancelled, moved or over. A shared link must say so. No params here, so all three languages. */
export default function ItemGone() {
  return (
    <div className="stack" style={{ maxWidth: 520, margin: '40px auto', textAlign: 'center' }} data-testid="item-gone">
      <h1>This is no longer listed</h1>
      <p>It may be cancelled, moved or over. Check with the organiser before you go.</p>
      <p lang="ca">Ja no surt a Kiddu. Pot ser que s’hagi cancel·lat, canviat o acabat. Consulteu-ho amb l’organització abans d’anar-hi.</p>
      <p lang="es">Ya no aparece en Kiddu. Puede que se haya cancelado, cambiado o terminado. Consultadlo con la organización antes de ir.</p>
      <p><a className="btn secondary" href="/">Kiddu</a></p>
    </div>
  );
}
