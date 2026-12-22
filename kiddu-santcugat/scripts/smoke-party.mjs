// Read-only check of a live party after every deploy: node scripts/smoke-party.mjs <invitation URL>
// Never submits anything. Exits 1 if the invitation, its picture or its calendar file is broken.
import { hiddenIn } from './picture-check.mjs';
const url = process.argv[2];
if (!/^https:\/\/[^/]+\/(ca|es|en)\/party\/[\w-]+$/.test(url ?? '')) { console.error('usage: node scripts/smoke-party.mjs https://<site>/<lang>/party/<id>'); process.exit(2); }
const { origin } = new URL(url);
const id = url.split('/').pop();
const fail = [];
for (const lang of ['ca', 'es', 'en']) {
  const r = await fetch(`${origin}/${lang}/party/${id}`);
  const h = await r.text();
  if (r.status !== 200) { fail.push(`${lang} invitation ${r.status}`); continue; }
  for (const [what, needle] of [['answer counts', 'data-testid="party-counts"'], ['reply form', 'name="status"'], ['picture', 'data-testid="party-image"']]) if (!h.includes(needle)) fail.push(`${lang}: no ${what}`);
  const c = /data-yes="(\d+)" data-no="(\d+)" data-pending="(\d+)"/.exec(h) ?? /data-yes="(\d+)"[^>]*data-no="(\d+)"[^>]*data-pending="(\d+)"/.exec(h);
  if (lang === 'en') console.log('answers: coming', c?.[1], '· not coming', c?.[2], '· waiting', c?.[3]);
}
const html = await (await fetch(url)).text();
const img = /property="og:image" content="([^"]+)"/.exec(html)?.[1];
if (img) { const r = await fetch(img); if (r.status !== 200 || !r.headers.get('content-type')?.startsWith('image/')) fail.push(`picture ${r.status}`); else { const h = hiddenIn(await r.arrayBuffer()); if (h.length) fail.push(`picture hides data (${h.join(', ')}): upload it again from the host page`); } }
const ics = await fetch(`${origin}/api/party/${id}/ics`);
const ev = (await ics.text()).split('BEGIN:VEVENT')[1] ?? '';
if (ics.status !== 200 || !/DTSTART;TZID=Europe\/Madrid:\d{8}T\d{6}/.test(ev)) fail.push(`calendar ${ics.status}`);
else console.log('calendar:', /DTSTART[^\r\n]*/.exec(ev)[0]);
const host = await fetch(`${origin}/en/party/${id}/host`);
if (host.status !== 404) fail.push(`host page is open without the host key (${host.status})`);
console.log(fail.length ? `BROKEN: ${fail.join('; ')}` : 'OK: invitation, picture, calendar and host protection work');
process.exit(fail.length ? 1 : 0);
