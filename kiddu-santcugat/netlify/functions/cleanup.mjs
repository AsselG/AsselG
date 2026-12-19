// Daily: deletes events and playdates past their deletion date (the promise shown on every event page).
// The work happens in the site's /api/cleanup route; this only rings the bell.
export default async () => {
  const base = process.env.URL || 'https://kiddu-santcugat.netlify.app';
  const res = await fetch(`${base}/api/cleanup`, { method: 'POST', headers: { authorization: `Bearer ${process.env.KIDDU_ADMIN_KEY ?? ''}` } });
  console.log('cleanup', res.status, await res.text());
  return new Response(null, { status: res.ok ? 200 : 500 });
};

export const config = { schedule: '@daily' };
