import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { ChangedError, decide, differences, firstText, getDraft, publishDraft, PublishError, rejectDraft, replaceDraft, seenOf, takeTheirs } from '@/lib/gathering';
import { loadPlaces, placeAt } from '@/lib/places';
import { pickAllowed, cleanText } from '@/lib/social-logic';
import { siteConfig } from '@/lib/config';
import { readForm, see } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import type { Theme } from '@/lib/types';

const num = (v: string, min: number, max: number) => { if (v.trim() === '') return null; const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const dt = (v: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? v : undefined);

/** Editor actions on a draft: save edits, publish, or reject with a reason. */
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return new NextResponse('Not found', { status: 404 });
  const form = await readForm(req);
  const d = await getDraft(form.get('id'));
  const back = `/${form.lang}/admin/queue/${form.get('id')}`;
  if (!d) return see(req, `/${form.lang}/admin/queue`);
  const now = await clock();
  const action = form.get('action');

  if (action === 'reject') {
    const reason = cleanText(form.get('reason'), 200);
    if (!reason) return see(req, `${back}?error=reason`);
    await rejectDraft(d, reason, now);
    return see(req, `/${form.lang}/admin/queue`);
  }

  // The page may have been open since before the morning job, or another editor was faster: never decide on what they did not see.
  const read = JSON.stringify(d), was = cleanText(form.get('seenAs'), 160);
  const changed = () => see(req, `${back}?error=changed&was=${encodeURIComponent(was)}`);
  if (form.get('seen') !== seenOf(d)) return changed();
  const save = async (to: string) => { decide(d); return (await replaceDraft(d.id, d, read)) ? see(req, to) : changed(); };

  // Families keep seeing the published version until it is published again: a silent draft would mislead the editor.
  if (action !== 'publish' && d.status === 'published') return see(req, `${back}?error=live`);
  // Where the source and the draft say something else, the editor must say which one is right.
  const choices = differences(d).map((x) => ({ ...x, pick: form.get(`use-${x.key}`) }));
  if (choices.some((x) => x.pick !== 'mine' && !(/^\d$/.test(x.pick) && x.theirs[Number(x.pick)]))) return see(req, `${back}?error=choose`);

  // Apply the editor's fields.
  const lang = d.item.originalLanguage ?? 'ca', wasLive = d.status === 'published', refuse = (why: string) => see(req, `${back}?error=${why}`);
  // What did the editor change? Read the old value the same way as the new one, so that a long name is not "changed".
  const places = loadPlaces(), list = form.get('knownPlace'), text = (n: number) => (v: string) => cleanText(v, n);
  const touched = (name: string, old: unknown, read: (v: string) => unknown) => (read(form.get(name)) || null) !== (read(String(old ?? '')) || null);
  const at = (max: number) => (v: string) => num(v, -max, max)?.toString();
  const by = {
    list: list !== (placeAt(places, d.item)?.id ?? ''), name: touched('placeName', d.item.placeName, text(80)), address: touched('address', d.item.address, text(120)),
    point: touched('lat', d.item.lat, at(90)) || touched('lng', d.item.lng, at(180)),
  };
  const amount = (max: number) => (v: string) => num(v, 0, max)?.toString();
  const typed: Record<string, boolean> = {
    title: touched('title', firstText(d.item.title), text(120)), when: touched('start', d.item.start, dt) || touched('end', d.item.end, dt), where: by.list || by.name || by.address || by.point,
    price: touched('price', d.item.price, amount(500)), age: touched('ageMin', d.item.ageMin, amount(17)) || touched('ageMax', d.item.ageMax, amount(17)),
  };
  if (choices.some((x) => x.pick !== 'mine' && typed[x.key])) return refuse('both');
  if (by.list && list && (by.name || by.address || by.point)) return refuse('place');
  // A new name on the old point sends families to the old place.
  if (d.item.lat != null && !(by.list && list) && !by.point && (by.list || by.name || (by.address && !!d.item.address)) && form.get('pointOk') !== 'yes') return refuse('point');

  const i = d.item;
  const title = cleanText(form.get('title'), 120);
  if (title) i.title = { [lang]: title };
  const summary = cleanText(form.get('summary'), 300);
  if (summary !== (i.description?.[lang] ?? '')) { i.description = summary ? { [lang]: summary } : undefined; i.descriptionAiGenerated = false; }
  const themes = pickAllowed(form.all('themes'), siteConfig().themes as Theme[]);
  if (themes.length) i.themes = themes;
  i.ageMin = num(form.get('ageMin'), 0, 17); i.ageMax = num(form.get('ageMax'), 0, 17);
  i.price = num(form.get('price'), 0, 500);
  i.indoor = form.get('indoor') === 'yes';
  i.start = dt(form.get('start')); i.end = dt(form.get('end'));
  i.placeName = cleanText(form.get('placeName'), 80) || undefined;
  i.address = cleanText(form.get('address'), 120) || undefined;
  i.town = cleanText(form.get('town'), 60) || i.town;
  const known = by.list ? places.find((p) => p.id === list) : undefined; // only when the editor chose it: it may still say the old place
  if (known) { i.lat = known.lat; i.lng = known.lng; i.placeName = known.name; i.address = known.address; }
  else { const lat = num(form.get('lat'), -90, 90), lng = num(form.get('lng'), -180, 180); i.lat = lat; i.lng = lng; }
  const booking = cleanText(form.get('bookingUrl'), 300);
  i.bookingUrl = /^https?:\/\//.test(booking) ? booking : undefined;
  for (const x of choices) if (x.pick !== 'mine') takeTheirs(d, x.key, x.theirs[Number(x.pick)].says);
  if (i.type === 'event' && ((action === 'publish' && !i.start) || (i.start && i.end && i.end < i.start))) return refuse('date');
  d.edited = true; d.updatedAt = now;
  if (i.lat != null) d.issues = d.issues.filter((x) => !x.startsWith('Location unknown'));

  if (action === 'publish') {
    if ((d.cancelledBy?.length || d.status === 'withdrawn') && form.get('confirm') !== 'yes') return wasLive ? refuse('cancelled') : save(`${back}?error=cancelled`);
    if (i.lat == null) return wasLive ? refuse('location') : save(`${back}?error=location`);
    d.confirmed = d.cancelledBy?.length ? true : undefined;
    try { await publishDraft(d, 'editor', now, read); }
    catch (e) { if (e instanceof ChangedError) return changed(); if (e instanceof PublishError) return see(req, `${back}?error=location`); throw e; }
    return see(req, `/${form.lang}/admin/queue`);
  }
  return save(back);
}
