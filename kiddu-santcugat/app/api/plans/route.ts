import type { NextRequest } from 'next/server';
import { loadCatalogue } from '@/lib/catalogue';
import { eventDays, eventTime, isExpired } from '@/lib/filters';
import { pick } from '@/lib/i18n';
import { createPlan, groupById } from '@/lib/social';
import { audienceFor, startOnEventDay } from '@/lib/contexts/community/domain/plan';
import { cleanName, cleanText, validStart } from '@/lib/social-logic';
import { readForm, see, setCookie } from '@/lib/http';
import { currentProfile } from '@/lib/session';
import { now as clock } from '@/lib/server-context';
import { dateOf } from '@/lib/time';

export async function POST(req: NextRequest) {
  const form = await readForm(req);
  const now = await clock();
  const itemId = form.get('item') && form.get('item') !== 'other' ? form.get('item') : undefined;
  const item = itemId ? (await loadCatalogue()).items.find((i) => i.id === itemId && i.status === 'published') : undefined;
  const title = item ? pick(item.title, form.lang, item.originalLanguage) : cleanText(form.get('placeName'), 60);
  if (item && isExpired(item, now)) return see(req, `/${form.lang}/plan/new?item=${item.id}`); // the page says it is over
  const days = item ? eventDays(item, dateOf(now)) : [], date = form.get('date'), time = form.get('time');
  const start = days.length ? startOnEventDay(days, eventTime(item!), date, time) : validStart(date, time, now);
  const me = await currentProfile();
  const group = form.get('group') ? await groupById(form.get('group')) : null;
  const shared = audienceFor(me, group, form.get('audience'), form.all('invited'));
  const name = me ? me.firstName : cleanName(form.get('name'));
  const back = new URLSearchParams();
  if (item) back.set('item', item.id);
  if (shared.groupId) back.set('group', shared.groupId);
  if (!title || !start || !name) return see(req, `/${form.lang}/plan/new?${back}&error=1`);

  const address = !item ? cleanText(form.get('address'), 120) || undefined : undefined;
  const plan = await createPlan({
    title, itemId: item?.id, address, ...shared,
    start, note: cleanText(form.get('note'), 140), organiserName: name, organiserProfileId: me?.id,
  }, now);
  const res = see(req, `/${form.lang}/p/${plan.id}?o=${plan.organiserToken}`);
  setCookie(res, req, `kiddu_o_${plan.id}`, plan.organiserToken);
  return res;
}
