import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { ChangedError, decide, differences, firstText, getDraft, publishDraft, PublishError, rejectDraft, replaceDraft, SAME_POINT_KM, seenOf, takeTheirs } from '@/lib/gathering';
import { loadPlaces, placeAt } from '@/lib/places';
import { pickAllowed, cleanText } from '@/lib/social-logic';
import { areaConfig, siteConfig } from '@/lib/config';
import { readForm, see } from '@/lib/http';
import { now as clock } from '@/lib/server-context';
import { distanceKm } from '@/lib/geo';
import { nearHere } from '@/pipeline/feeds';
import type { Theme } from '@/lib/types';

const num = (v: string, min: number, max: number) => { if (v.trim() === '') return null; const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const dt = (v: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? v : undefined);

/** The longest text an editor can type. What came from a source may be longer and stays whole when it is not touched. */
const MAX = { title: 120, summary: 300, placeName: 80, address: 120, town: 60, bookingUrl: 300 };
const line = (v: unknown) => cleanText(v, 5000);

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
  const places = loadPlaces(), list = form.get('knownPlace');
  const touched = (name: string, old: unknown, read: (v: string) => unknown) => (read(form.get(name)) || null) !== (read(String(old ?? '')) || null);
  const at = (max: number) => (v: string) => num(v, -max, max)?.toString();
  const by = {
    list: list !== (placeAt(places, d.item)?.id ?? ''), name: touched('placeName', d.item.placeName, line), address: touched('address', d.item.address, line),
    point: touched('lat', d.item.lat, at(90)) || touched('lng', d.item.lng, at(180)), town: touched('town', d.item.town, line),
  };
  const amount = (max: number) => (v: string) => num(v, 0, max)?.toString();
  const typed: Record<string, boolean> = {
    title: touched('title', firstText(d.item.title), line), when: touched('start', d.item.start, dt) || touched('end', d.item.end, dt), where: by.list || by.name || by.address || by.point || by.town,
    price: touched('price', d.item.price, amount(500)), age: touched('ageMin', d.item.ageMin, amount(99)) || touched('ageMax', d.item.ageMax, amount(99)),
  };
  if (choices.some((x) => x.pick !== 'mine' && typed[x.key])) return refuse('both');
  if (by.list && list && (by.name || by.address || by.point)) return refuse('place');
  const old: Record<keyof typeof MAX, string | undefined> = { title: firstText(d.item.title), summary: firstText(d.item.description), placeName: d.item.placeName, address: d.item.address, town: d.item.town, bookingUrl: d.item.bookingUrl };
  if ((Object.keys(MAX) as (keyof typeof MAX)[]).some((k) => touched(k, old[k], line) && line(form.get(k)).length > MAX[k])) return refuse('long');
  const lat = num(form.get('lat'), -90, 90), lng = num(form.get('lng'), -180, 180);
  // What we cannot use is refused: dropping it would publish something else than what the editor typed.
  const bad = (name: string, read: (v: string) => unknown) => !!form.get(name).trim() && read(form.get(name)) == null;
  const age = (v: string) => num(v, 0, 99), from = age(form.get('ageMin')), to = age(form.get('ageMax'));
  if (!line(form.get('title')) || bad('ageMin', age) || bad('ageMax', age) || (from != null && to != null && to < from) || bad('price', (v) => num(v, 0, 500)) || bad('start', dt) || bad('end', dt)
    || (form.get('bookingUrl').trim() && !/^https?:\/\//.test(form.get('bookingUrl').trim())) || (by.point && !nearHere(lat, lng))) return refuse('value');
  // Name, address, town and point are one place: whoever changes a part of it must look at the rest, or families go to the old place.
  const had = d.item.lat != null && d.item.lng != null;
  const moved = by.point && (!had || lat == null || lng == null || distanceKm(d.item.lat!, d.item.lng!, lat, lng) >= SAME_POINT_KM);
  const whole = by.name && moved && by.town && (by.address || !d.item.address);
  if ((had || lat != null) && !(by.list && list) && !whole && (by.list || by.name || by.address || by.town || moved) && form.get('placeOk') !== 'yes') return refuse('point');
  // A new first day beside the old last day (or the other way round) makes it an event of other days than anybody meant.
  const dayOf = (v: string | undefined) => (v ?? '').slice(0, 10), start = dt(form.get('start')), end = dt(form.get('end'));
  if (d.item.end && start && end && (dayOf(start) !== dayOf(d.item.start)) !== (dayOf(end) !== dayOf(d.item.end)) && form.get('endOk') !== 'yes') return refuse('end');

  const i = d.item;
  i.title = { [lang]: line(form.get('title')) };
  const summary = line(form.get('summary'));
  if (summary !== line(old.summary ?? '')) { i.description = summary ? { [lang]: summary } : undefined; i.descriptionAiGenerated = false; }
  const themes = pickAllowed(form.all('themes'), siteConfig().themes as Theme[]);
  if (themes.length) i.themes = themes;
  i.ageMin = from; i.ageMax = to;
  i.price = num(form.get('price'), 0, 500);
  i.indoor = form.get('indoor') === 'yes';
  i.start = start; i.end = end;
  i.placeName = line(form.get('placeName')) || undefined;
  i.address = line(form.get('address')) || undefined;
  i.town = line(form.get('town')) || i.town;
  const known = by.list ? places.find((p) => p.id === list) : undefined; // only when the editor chose it: it may still say the old place
  if (known) { i.lat = known.lat; i.lng = known.lng; i.placeName = known.name; i.address = known.address; if (!by.town) i.town = areaConfig().name; } // the list holds places of our own area
  else { i.lat = lat; i.lng = lng; }
  const booking = line(form.get('bookingUrl'));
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
