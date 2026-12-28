// Daily, early in the morning: reads the town hall's agenda and (once a week) OpenStreetMap, so families see what is on today.
// The work happens in the site's /api/gather route; this only rings the bell, once per kind of source to keep each call short.
export default async () => {
  const base = process.env.URL || 'https://kiddu-santcugat.netlify.app';
  let ok = true;
  for (const type of ['rss', 'overpass']) {
    try {
      const res = await fetch(`${base}/api/gather?type=${type}`, { method: 'POST', headers: { authorization: `Bearer ${process.env.KIDDU_ADMIN_KEY ?? ''}` } });
      console.log('gather', type, res.status, (await res.text()).slice(0, 2000));
      ok &&= res.ok;
    } catch (e) { console.log('gather', type, String(e)); ok = false; }
  }
  return new Response(null, { status: ok ? 200 : 500 });
};

export const config = { schedule: '23 4 * * *' };
