// Round 6 probes. LOCAL ONLY. Needs two servers on ONE file store: HEAD (ef2ea32) and LIVE (0d72b38).
//   HEAD=http://localhost:3201 LIVE=http://localhost:3202 STORE=<KIDDU_STORE_DIR of both> OUT=<dir> node round6-probe.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const { HEAD, LIVE, STORE, OUT = '.' } = process.env;
for (const u of [HEAD, LIVE]) if (!/^http:\/\/localhost:/.test(u ?? '')) throw new Error('local servers only');
const browser = await chromium.launch();
const phone = async (o = {}) => { const c = await browser.newContext({ viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, ...o }); c.setDefaultTimeout(8000); return c.newPage(); };
const id = (x) => `[data-testid="${x}"]`;
const log = (...a) => console.log(...a);

async function party(base, extra = {}) {
  const host = await phone();
  const r = await host.request.post(`${base}/api/party`, { maxRedirects: 0, multipart: { lang: 'en', honoree: 'Laia', date: '2099-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nPasta', children: 'Pau\nJan', ...extra } });
  const p = /party\/([\w-]+)\/host/.exec(r.headers().location)[1];
  await host.goto(`${base}/en/party/${p}`);
  const kid = async (n) => host.locator('select[name="guest"] option', { hasText: n }).getAttribute('value');
  const ids = { Pau: await kid('Pau'), Jan: await kid('Jan') };
  const doc = (n) => path.join(STORE, `${encodeURIComponent(`partyans:${p}:${ids[n]}`)}.json`);
  return { p, ids, url: (b = base) => `${b}/en/party/${p}`, doc, stored: (n) => { try { return JSON.parse(fs.readFileSync(doc(n), 'utf8')); } catch { return null; } },
    row: async (n, b = base) => { await host.goto(`${b}/en/party/${p}/host`); return (await host.locator(`${id('host-guest')}[data-child="${n}"] td`).allInnerTexts()).slice(0, 5).map((x) => x.replace(/\s+/g, ' ')); } };
}
async function fill(pg, x, a) {
  if (a.child) await pg.locator(id('party-child')).selectOption(x.ids[a.child]);
  if (a.status) await pg.locator(`input[name="status"][value="${a.status}"]`).check();
  if (a.food) await pg.locator(id('party-food')).selectOption(a.food);
  if (a.sib) { await pg.evaluate(() => { document.querySelector('.party-more').open = true; }); await pg.locator(id('party-sibling-name')).first().fill(a.sib[0]); await pg.locator(id('party-sibling-food')).first().selectOption(a.sib[1]); }
  if (a.adults !== undefined) await pg.locator('input[name="adults"]').fill(a.adults);
  if (a.parent) await pg.locator('input[name="parent"]').fill(a.parent);
  if (a.note) await pg.locator(id('party-note')).fill(a.note);
}
const send = async (pg) => { await Promise.all([pg.waitForURL(/[?&](ok|err)=/), pg.locator(id('party-send')).click()]); await pg.waitForLoadState('networkidle'); return new URL(pg.url()).search.replace(/t=\d+/, 't=…'); };
const MUM = { child: 'Pau', status: 'yes', food: 'Pizza', sib: ['Ona', 'Pasta'], adults: '2', parent: 'Marta', note: 'Nut allergy' };
const pick = (g) => g && ({ status: g.status, food: g.food, sib: g.siblings.map((s) => s.name).join(), adults: g.adults, parent: g.parent, note: g.note });
const run = async (name, f) => { try { log(`\n== ${name}`); await f(); } catch (e) { log('PROBE ERROR', String(e.message).split('\n').slice(0, 4).join(' | ')); } };

await run('P1 adults 2, plans change to nobody staying, parent does what the help says (leaves it empty)', async () => {
  const x = await party(HEAD), mum = await phone(); await mum.goto(x.url()); await fill(mum, x, MUM); await send(mum);
  log('help text:', await mum.locator('#pa-help').innerText());
  log(await send(mum), '| parent sees:', (await mum.locator(id('party-thanks')).innerText()).trim(), '| host row:', await x.row('Pau'));
});
await run('P2 yes with 2 adults, then "no", then "yes" again with the field empty', async () => {
  const x = await party(HEAD), mum = await phone(); await mum.goto(x.url()); await fill(mum, x, MUM); await send(mum);
  await fill(mum, x, { status: 'no' }); await send(mum); log('after no:', pick(x.stored('Pau')));
  await fill(mum, x, { status: 'yes', food: 'Pizza' }); await send(mum); log('after yes:', pick(x.stored('Pau')));
});
await run('P3 other child, leave the page, Back, first child again, send', async () => {
  const x = await party(HEAD), mum = await phone(); await mum.goto(x.url()); await fill(mum, x, MUM); await send(mum);
  await fill(mum, x, { child: 'Jan' });
  await mum.goto(`${HEAD}/en/privacy`); await mum.goBack({ waitUntil: 'networkidle' });
  const state = () => mum.evaluate(() => ({ child: document.querySelector('#pg').selectedOptions[0].text, food: document.querySelector('#pf').value, sib: document.querySelector('[name=sibName]').value, seen: [...document.querySelectorAll('[name=seenSib],[name=seenFor]')].map((e) => `${e.name}:${e.disabled ? 'off' : 'on'}`).join() }));
  log('after Back:', await state());
  await fill(mum, x, { child: 'Pau', status: 'yes', food: 'Pizza' }); log('before send:', await state());
  await send(mum); log('stored:', pick(x.stored('Pau')));
});
await run('P4 child changed before the scripts have loaded (slow connection)', async () => {
  const x = await party(HEAD), mum = await phone(); await mum.goto(x.url()); await fill(mum, x, MUM); await send(mum);
  let go; const gate = new Promise((r) => { go = r; });
  await mum.route('**/_next/static/**/*.js', async (r) => { await gate; await r.continue(); });
  await mum.goto(x.url(), { waitUntil: 'commit' }); await mum.locator(id('party-send')).waitFor();
  await fill(mum, x, { child: 'Jan' }); go(); await mum.waitForLoadState('networkidle');
  log('form for Jan shows food', await mum.locator('#pf').inputValue(), 'and', await mum.locator(id('party-sibling-name')).first().inputValue());
  log(await send(mum), 'Jan stored:', pick(x.stored('Jan')), '| Pau:', pick(x.stored('Pau')));
});
await run('P5 non-interference: same requests, private fields changed in the store, everything returned compared', async () => {
  const x = await party(HEAD), mum = await phone(); await mum.goto(x.url()); await fill(mum, x, MUM); await send(mum);
  const own = (await mum.context().cookies()).find((c) => c.name === `kiddu_party_${x.p}`).value, base = x.stored('Pau');
  const cookies = { none: '', own, bareId: x.ids.Pau, forged: `${x.ids.Pau}.${'A'.repeat(43)}`, otherChild: `${x.ids.Jan}.${own.split('.')[1]}` };
  const variants = [{ adults: 0, parent: undefined, note: undefined }, { adults: 2, parent: 'Zebedia', note: 'SECRETNOTE' }, { adults: 4, parent: 'Quimeta', note: 'OTHERNOTE'.repeat(30) }];
  const paths = ['', `?g=${x.ids.Pau}`, `?g=${x.ids.Pau}&err=food`, `?g=${x.ids.Pau}&err=many`, `?ok=yes&t=${Date.now()}`, '?ok=yes&note=kept', '?ok=no&note=removed'];
  const norm = (s) => s.replace(/DTSTAMP:\S+/g, '').replace(/\d{13}/g, 'T').replace(/nonce="[^"]*"/g, '');
  let diffs = 0, n = 0, leaks = 0; const seen = new Map();
  for (const [vi, v] of variants.entries()) {
    fs.writeFileSync(x.doc('Pau'), JSON.stringify({ ...base, ...v }));
    for (const [cn, c] of Object.entries(cookies)) {
      const headers = c ? { cookie: `kiddu_party_${x.p}=${c}` } : {};
      const urls = ['en', 'ca', 'es'].flatMap((l) => paths.map((q) => `/${l}/party/${x.p}${q}`)).concat(`/api/party/${x.p}/ics?lang=en`);
      for (const u of urls) for (const rsc of u.startsWith('/api') ? [0] : [0, 1]) {
        const r = await fetch(HEAD + u, { headers: { ...headers, ...(rsc && { RSC: '1' }) }, redirect: 'manual' });
        const body = `${r.status} ${norm(await r.text())}`; n++;
        if (/Zebedia|Quimeta|SECRETNOTE|OTHERNOTE/.test(body)) { leaks++; log('LEAK', cn, u); }
        const k = `${cn} ${u} ${rsc}`; if (!vi) seen.set(k, body); else if (seen.get(k) !== body) diffs++;
      }
    }
  }
  log(`${n} responses, ${leaks} contain a private word, ${diffs} differ byte for byte (mostly Next's random ids: see Q1 in round6-probe-b.mjs for the real comparison)`);
  // Redirects of the answer route, stranger without cookie
  const out = new Set();
  for (const v of variants) for (const clear of ['', '1']) { fs.writeFileSync(x.doc('Pau'), JSON.stringify({ ...base, ...v }));
    const f = new FormData(); for (const [k, val] of Object.entries({ lang: 'en', guest: x.ids.Pau, status: 'yes', food: 'Pizza', adults: '', note: 'x'.repeat(300), ...(clear && { clearNote: clear }) })) f.append(k, val);
    const r = await fetch(`${HEAD}/api/party/${x.p}/answer`, { method: 'POST', body: f, redirect: 'manual' }); out.add(`clear=${clear || 0} ${r.status} ${r.headers.get('location').replace(/t=\d+/, 't=…').replace(HEAD, '')}`); }
  log('answer route replies:', [...out]);
});
await run('P6 answered on the live version, comes back after the deploy', async () => {
  const x = await party(LIVE), mum = await phone(); await mum.goto(x.url(LIVE)); await fill(mum, x, MUM); await send(mum);
  const before = x.stored('Pau'); log('live stored fields:', Object.keys(before).sort().join());
  await mum.goto(x.url(HEAD));
  log('new page: adults=', JSON.stringify(await mum.locator('#pa').inputValue()), 'sister=', await mum.locator(id('party-sibling-name')).first().inputValue(), 'note in page:', (await mum.content()).includes('Nut allergy'));
  await fill(mum, x, { food: 'Pasta', parent: 'Marta' }); await send(mum);
  log('new stored fields: ', Object.keys(x.stored('Pau')).sort().join()); log('after:', pick(x.stored('Pau')));
  const dad = await phone(); await dad.goto(x.url(HEAD)); await fill(dad, x, { child: 'Pau', status: 'yes', food: 'Pizza', note: 'Picked up 19:30' }); await send(dad); log('after dad:', pick(x.stored('Pau')));
});
await run('P7 page opened on the live version, sent after the deploy', async () => {
  const x = await party(LIVE), mum = await phone(); await mum.goto(x.url(LIVE)); await fill(mum, x, MUM); await send(mum);
  const dad = await phone(); await dad.goto(x.url(LIVE)); await fill(dad, x, { child: 'Pau', status: 'yes', food: 'Pasta', note: 'Picked up 19:30' });
  await dad.evaluate((h) => { const f = document.querySelector('form[action$="/answer"]'); f.action = h + new URL(f.action).pathname; }, HEAD);
  await send(dad); log('old form, adults untouched (0 filled in by the live page):', pick(x.stored('Pau')));
});
await run('P8 LIVE VERSION: the second parent writes a note', async () => {
  const x = await party(LIVE), mum = await phone(), dad = await phone(); await mum.goto(x.url()); await fill(mum, x, MUM); await send(mum);
  await dad.goto(x.url()); await fill(dad, x, { child: 'Pau', status: 'yes', food: 'Pizza', note: 'Picked up 19:30' }); log(await send(dad)); log('live stored:', pick(x.stored('Pau')), '| host row:', await x.row('Pau'));
});
await run('P9 "Remove the notes" ticked, then the child is changed', async () => {
  const x = await party(HEAD), jan = await phone(), mum = await phone();
  await jan.goto(x.url()); await fill(jan, x, { ...MUM, child: 'Jan', note: 'Asthma', sib: undefined }); await send(jan);
  await mum.goto(x.url()); await fill(mum, x, MUM); await send(mum);
  await mum.locator(id('party-note-clear')).check(); await fill(mum, x, { child: 'Jan', status: 'yes', food: 'Pasta' });
  log(await send(mum), 'Jan:', pick(x.stored('Jan')), '| Pau:', pick(x.stored('Pau')));
});
await run('P10 320px, Catalan and Spanish, light and dark: sideways scroll and field heights', async () => {
  const x = await party(HEAD);
  for (const [l, colorScheme] of [['ca', 'light'], ['es', 'dark'], ['en', 'light']]) {
    const pg = await phone({ viewport: { width: 320, height: 760 }, deviceScaleFactor: 1, colorScheme }); await pg.goto(`${HEAD}/${l}/party/${x.p}?g=${x.ids.Pau}`, { waitUntil: 'networkidle' });
    log(l, await pg.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth, adultsH: Math.round(document.querySelector('#pa').getBoundingClientRect().height), parentTop: Math.round(document.querySelector('#pp').getBoundingClientRect().top - document.querySelector('#pa').getBoundingClientRect().top) })));
    await pg.locator('.party-pair').first().screenshot({ path: path.join(OUT, `pair-${l}.png`) });
  }
});
await browser.close();
