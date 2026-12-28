// Daily: deletes events and playdates past their deletion date (the promise shown on every event page).
// The work happens in the site's /api/cleanup route; this only rings the bell.
export default async () => {
  const base = process.env.URL || 'https://kiddu-santcugat.netlify.app';
  let res, body;
  const until = Date.now() + 20_000; // scheduled functions may run 30 s
  do {
    res = await fetch(`${base}/api/cleanup`, { method: 'POST', headers: { authorization: `Bearer ${process.env.KIDDU_ADMIN_KEY ?? ''}` } });
    body = await res.text();
    console.log('cleanup', res.status, body);
  } while (res.ok && body.includes('"stopped":true') && Date.now() < until); // the rest is done tomorrow, from where it stopped
  return new Response(null, { status: res.ok ? 200 : 500 });
};

export const config = { schedule: '@daily' };
