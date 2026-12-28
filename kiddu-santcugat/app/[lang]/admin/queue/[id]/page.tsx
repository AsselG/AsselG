import { Fragment } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isLang } from '@/lib/i18n';
import { requireAdmin } from '@/lib/admin';
import { differences, firstText, getDraft, listDrafts, newParts, nowSays, seenOf, type Evidence } from '@/lib/gathering';
import { loadPlaces, placeAt } from '@/lib/places';
import { siteConfig } from '@/lib/config';
import AdminNav from '@/components/AdminNav';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin · review', robots: { index: false, follow: false } };

/** Splits the source text so every quote the AI used is highlighted; quotes that are not there stay unhighlighted. */
function highlight(text: string, ev: Evidence): React.ReactNode[] {
  const quotes = Object.values(ev).filter((q): q is string => !!q && q.length > 2);
  const lower = text.toLowerCase();
  const marks: [number, number][] = [];
  for (const q of quotes) { const i = lower.indexOf(q.toLowerCase()); if (i >= 0) marks.push([i, i + q.length]); }
  marks.sort((a, b) => a[0] - b[0]);
  const out: React.ReactNode[] = [];
  let pos = 0;
  marks.forEach(([a, b], n) => { if (a < pos) return; out.push(text.slice(pos, a)); out.push(<mark key={n}>{text.slice(a, b)}</mark>); pos = b; });
  out.push(text.slice(pos));
  return out;
}

export default async function Review({ params, searchParams }: { params: Promise<{ lang: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  await requireAdmin();
  const d = await getDraft(id);
  if (!d) notFound();
  const sp = await searchParams;
  const pending = await listDrafts('pending');
  const i = d.item;
  const differs = differences(d);
  const seenAs = [i.start?.replace('T', ' '), i.placeName, d.status].filter(Boolean).join(', ');
  const themes = siteConfig().themes;
  const places = loadPlaces();
  const allText = d.sources.map((s) => s.excerpt).join('\n').toLowerCase().replace(/\s+/g, ' ');
  const missing = (Object.entries(d.evidence) as [string, string | null][]).filter(([, q]) => q && !allText.includes(q.toLowerCase().replace(/\s+/g, ' ')));
  const texts = d.sources.map((s) => {
    const before = d.read?.[s.url], parts = newParts(s.excerpt, before), removed = before === undefined ? [] : newParts(before, s.excerpt).filter((x) => x.fresh).map((x) => x.text.trim());
    return { s, removed, parts: parts.some((x) => x.fresh) || removed.length ? parts : null };
  });
  const keeps = d.status === 'published' ? 'Nothing was saved. Families still see the version from before. ' : ''; // Publish was refused
  const changedText = texts.some((x) => x.parts);
  const field = (name: string, label: string, value: string | number | null | undefined, type = 'text') => (
    <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} type={type} defaultValue={value ?? ''} step={type === 'number' ? 'any' : undefined} /></div>
  );
  return (
    <div className="stack">
      <AdminNav lang={lang} active="queue" pending={pending.length} />
      {sp.error === 'both' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: you typed something new and also chose the source&apos;s version. Do one of both: to publish what you type, choose &quot;The draft&quot;.</p>}
      {sp.error === 'place' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: you chose another place in the list and also typed a place, address or coordinates. Do one of both.</p>}
      {sp.error === 'point' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: you changed only a part of the place, and families read the name and follow the map. Choose a known place, change name, address, town and coordinates together, or tick that they belong together.</p>}
      {sp.error === 'value' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: something you typed cannot be used. The title cannot be empty, ages go from 0 to 99 (low to high), the price from 0 to 500, the point must be in Catalonia (latitude about 41, longitude about 2), and a booking link starts with http:// or https://.</p>}
      {sp.error === 'end' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: you changed only one of the days in &quot;Starts&quot; and &quot;Ends&quot;. Change the other one too, leave &quot;Ends&quot; empty, or tick that the other day is still right.</p>}
      {sp.error === 'long' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: something you typed is too long. At most 120 characters for the title and the address, 80 for the place name, 60 for the town, 300 for the summary and the booking link.</p>}
      {sp.error === 'date' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: an event needs a day on which it starts, and it cannot end before it starts.</p>}
      {sp.error === 'location' && <p className="alert danger" role="alert" data-testid="admin-error">{keeps}This draft needs a location for the map: choose a known place or enter coordinates.</p>}
      {sp.error === 'cancelled' && <p className="alert danger" role="alert" data-testid="admin-error">{keeps || 'Not published: '}Its source says this event is cancelled, or no longer lists it. If you checked with the organiser that it does take place, tick the box and publish.</p>}
      {sp.error === 'changed' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved: this event changed while your page was open. You were looking at: {sp.was || 'an older version'}. {d.unread ? 'The source, no longer read, last said' : 'The source says now'}: {nowSays(d)}{d.cancelledBy?.length ? ' (cancelled)' : d.status === 'withdrawn' ? ' (taken off)' : ''}. Read the source text again and decide.</p>}
      {sp.error === 'choose' && <p className="alert danger" role="alert" data-testid="admin-error">Nothing was saved. Choose which version is right: the source&apos;s or yours.</p>}
      {(sp.error === 'live' || d.status === 'published') && <p className={sp.error === 'live' ? 'alert danger' : 'note'} data-testid="live-note">{sp.error === 'live' && 'Nothing was saved. '}Families see this event now. Changes count only when you press Publish.</p>}
      {sp.error === 'reason' && <p className="alert danger" role="alert" data-testid="admin-error">Write a reason to reject it.</p>}
      {d.unread && <p className="alert danger" data-testid="unread">Its source is no longer read: Kiddu would not notice a change or a cancellation. Check with the organiser.</p>}
      <div className="page-head">
        <h1>{firstText(i.title)}</h1>
        <p><span data-testid="confidence" data-value={d.confidence}>{Math.round(d.confidence * 100)}% confidence</span> · {d.status} · model {d.model}</p>
      </div>
      {d.issues.length > 0 && <ul className="people">{d.issues.map((x) => <li key={x} data-testid="issue">{x}</li>)}</ul>}
      {d.model !== 'feed' && missing.length > 0 && (
        <div className="panel" style={{ padding: 14 }}>
          <strong>Quotes the AI gave that are not on the page</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{missing.map(([f, q]) => <li key={f} data-testid="missing-quote">{f}: “{q}”</li>)}</ul>
        </div>
      )}

      <div className="review-grid">
        <form className="panel form" method="post" action="/api/admin/draft" style={{ maxWidth: 'none' }}>
          <input type="hidden" name="lang" value={lang} /><input type="hidden" name="id" value={d.id} />
          <input type="hidden" name="seen" value={seenOf(d)} /><input type="hidden" name="seenAs" value={seenAs} />
          {differs.map((x) => (
            <fieldset key={x.key} className="checks stacked" data-testid="difference"><legend>{x.label}: the source and the draft differ. Which is right?</legend>
              {x.theirs.map((o, n) => <Fragment key={o.label}><label><input type="radio" name={`use-${x.key}`} value={n} required />{d.unread ? 'The source, no longer read, last said' : 'The source now'}: {o.label}</label>{o.map && <a className="link" href={o.map} target="_blank" rel="noopener noreferrer">See the source&apos;s point on a map ↗</a>}</Fragment>)}
              <label><input type="radio" name={`use-${x.key}`} value="mine" required />The draft, as in the fields below: {x.mine}</label>
            </fieldset>
          ))}
          {field('title', 'Title', firstText(i.title))}
          <div className="field"><label htmlFor="summary">Summary (AI, in its own words)</label><textarea id="summary" name="summary" rows={3} defaultValue={firstText(i.description)} /></div>
          <fieldset className="checks"><legend>Themes</legend>{themes.map((t) => <label key={t}><input type="checkbox" name="themes" value={t} defaultChecked={i.themes.includes(t as never)} />{t}</label>)}</fieldset>
          <div className="row whole">{field('start', 'Starts', i.start, 'datetime-local')}{field('end', 'Ends', i.end, 'datetime-local')}</div>
          {i.end && <label className="check-line"><input type="checkbox" name="endOk" value="yes" /> I changed only the first or only the last day. The other day is still right.</label>}
          <div className="row">{field('ageMin', 'Age from', i.ageMin, 'number')}{field('ageMax', 'Age to', i.ageMax, 'number')}{field('price', 'Price (€, 0 = free)', i.price, 'number')}</div>
          <div className="field"><label htmlFor="indoor">Indoor or outdoor</label><select id="indoor" name="indoor" defaultValue={i.indoor ? 'yes' : 'no'}><option value="yes">Indoor</option><option value="no">Outdoor</option></select></div>
          <div className="field"><label htmlFor="knownPlace">Known place</label>
            <select id="knownPlace" name="knownPlace" defaultValue={placeAt(places, i)?.id ?? ''}>
              <option value="">Not in the list</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="row whole">{field('placeName', 'Place name', i.placeName)}{field('address', 'Address', i.address)}{field('town', 'Town', i.town)}</div>
          <div className="row">{field('lat', 'Latitude', i.lat, 'number')}{field('lng', 'Longitude', i.lng, 'number')}</div>
          <label className="check-line"><input type="checkbox" name="placeOk" value="yes" /> I changed only a part of the place. Name, address, town and point on the map belong together.</label>
          {field('bookingUrl', 'Booking link', i.bookingUrl, 'url')}
          {(!!d.cancelledBy?.length || d.status === 'withdrawn') && <label className="check-line"><input type="checkbox" name="confirm" value="yes" /> Its source {d.cancelledBy?.length ? 'says cancelled' : 'no longer lists it'}. I checked with the organiser: it does take place.</label>}
          <div className="answers">
            <button className="btn" type="submit" name="action" value="publish">Publish</button>
            {d.status !== 'published' && <button className="btn secondary" type="submit" name="action" value="save">Save draft</button>}
          </div>
          <div className="field" style={{ marginTop: 8 }}><label htmlFor="reason">Reason for rejecting</label><input id="reason" name="reason" type="text" maxLength={200} /></div>
          <div><button className="btn danger" type="submit" name="action" value="reject" formNoValidate>Reject</button></div>
        </form>

        <section className="panel">
          <h2>Source text</h2>
          <p className="note" style={{ marginTop: 0 }}>{changedText ? 'Highlighted: what is new since you last decided.' : 'Highlighted: the title, day and place that were read from this text.'}</p>
          {texts.map(({ s, parts, removed }) => (
            <div key={s.url} style={{ marginBottom: 14 }}>
              <a className="link" href={s.url} target="_blank" rel="noopener">{s.url}</a>
              <div className="source-text" data-testid="source-text">{parts ? parts.map((x, n) => (x.fresh ? <mark key={n}>{x.text}</mark> : x.text)) : highlight(s.excerpt, d.evidence)}</div>
              {removed.length > 0 && <p className="note" data-testid="text-removed">No longer in the text: {removed.join(' ')}</p>}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
