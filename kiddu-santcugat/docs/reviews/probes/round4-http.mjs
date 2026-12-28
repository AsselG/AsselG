// Round 4 probe, LOCAL ONLY. node round4-http.mjs <reviewed http://localhost:3200> <deployed http://localhost:3201>
// Both servers share one KIDDU_STORE_DIR, so "answered on the deployed version, then we deploy" is played for real.
const [NEW, OLD] = process.argv.slice(2);
for (const u of [NEW, OLD]) if (!/^http:\/\/localhost:\d+$/.test(u ?? '')) throw new Error('local servers only');
const post = async (base, path, fields, cookie = '') => {
  const body = new FormData();
  for (const [k, v] of Object.entries({ lang: 'en', ...fields })) for (const x of [v].flat()) body.append(k, x);
  const r = await fetch(base + path, { method: 'POST', body, redirect: 'manual', headers: cookie ? { cookie } : {} });
  return { status: r.status, to: r.headers.get('location') ?? '', cookie: (r.headers.getSetCookie()[0] ?? '').split(';')[0] };
};
const page = async (base, path, cookie = '') => (await fetch(base + path, { headers: cookie ? { cookie } : {} })).text();
async function party(base = NEW, children = 'Pau\nOna') {
  const r = await post(base, '/api/party', { honoree: 'Laia', date: '2027-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nPasta', children });
  const id = /party\/([\w-]+)\/host/.exec(r.to)[1];
  const html = await page(base, `/en/party/${id}`);
  const ids = Object.fromEntries([...html.matchAll(/<option value="([\w-]{6,})">([^<]+)<\/option>/g)].map((m) => [m[2], m[1]]));
  return { id, host: r.cookie, ids };
}
const send = (base, p, f, cookie) => post(base, `/api/party/${p.id}/answer`, { guest: p.ids.Pau, status: 'yes', food: 'Pizza', ...f }, cookie);
const hostNote = async (p, base = NEW) => [...(await page(base, `/en/party/${p.id}/host`, p.host)).matchAll(/data-testid="host-note">([^<]*)</g)].map((m) => m[1]);
const answeredBy = async (p, base = NEW) => (await page(base, `/en/party/${p.id}/host`, p.host)).match(/answered by [^<]*/)?.[0] ?? '(no parent name)';
const sibs = async (p, base = NEW) => (await page(base, `/en/party/${p.id}`)).replaceAll('<!-- -->', '').match(/data-testid="party-siblings">([^<]*(?:<!-- -->[^<]*)*)/)?.[1] ?? '(none)';
const say = (...a) => console.log(...a);
const full = (r) => r.to.includes('err=note');

say('\n[1] Can a stranger with the link learn a private note without ever seeing it?');
{
  const fill = async (p, total) => { // writes unique filler as separate notes; returns the first refused length
    let n = 0;
    while (total > 0) { const len = Math.min(300, total); const s = String(n++).padEnd(len, 'x'); const r = await send(NEW, p, { note: s }); if (full(r)) return false; total -= len + 3; }
    return true;
  };
  const four = async (p) => { const out = []; for (const c of 'abcd') out.push(full(await send(NEW, p, { note: c.repeat(300) })) ? 'refused' : 'ok'); return out.join(' '); };
  const none = await party(), has = await party();
  await send(NEW, has, { note: 'Nut allergy', parent: 'Marta' });
  say('  four 300-letter notes, child WITHOUT a note:', await four(none));
  say('  four 300-letter notes, child WITH a note   :', await four(has));
  // exact length: after 3 fillers the room left is 1209 - L - 3*303; probe with a 4th note, growing down until accepted
  const p = await party(); await send(NEW, p, { note: 'Nut allergy', parent: 'Marta' });
  for (const c of 'abc') await send(NEW, p, { note: c.repeat(300) });
  let len = 300; while (full(await send(NEW, p, { note: 'd'.repeat(len) }))) len--;
  const L = 1209 - 3 * 303 - 3 - len;
  say(`  length found for the hidden note: ${L} (real: ${'Nut allergy'.length})`);
  const guesses = ['Peanuts', 'No nuts', 'Celiac', 'Gluten free', 'Milk allergy', 'Nut allergy', 'Egg allergy', 'Asthma'];
  for (const g of guesses) say(`   guess ${JSON.stringify(g)}: ${full(await send(NEW, p, { note: g })) ? 'refused = wrong' : 'ACCEPTED = this is the note'}`);
  const pg = await page(NEW, `/en/party/${p.id}`);
  say('  is the note itself in the public page?', pg.includes('Nut allergy'));
}

say('\n[2] Same guesses on the deployed version (is the leak new?)');
{
  const p = await party(OLD); await send(OLD, p, { note: 'Nut allergy' });
  const seen = new Set(); for (const g of ['a'.repeat(300), 'Peanuts', 'Nut allergy']) seen.add((await send(OLD, p, { note: g })).to.replace(/g=[\w-]+/, 'g=ID'));
  say('  different replies seen:', [...seen]);
}

say('\n[3] Answered on the deployed version, then deploy, then the same phone opens the page and changes the food');
{
  const p = await party(OLD);
  const mum = await send(OLD, p, { parent: 'Marta', note: 'Nut allergy', sibName: ['Ona', '', ''], sibFood: ['Pasta', '', ''], adults: '2' });
  const form = (h) => ({ sibling: /name="sibName"[^>]*value="([^"]*)"/.exec(h)?.[1] ?? '', adults: /name="adults"[^>]*value="(\d)"/.exec(h)?.[1], yes: /value="yes"[^>]*checked|checked=""[^>]*value="yes"/.test(h) });
  const before = form(await page(OLD, `/en/party/${p.id}`, mum.cookie)), after = form(await page(NEW, `/en/party/${p.id}`, mum.cookie));
  say('  form before deploy:', before); say('  form after deploy :', after);
  say('  host before:', await answeredBy(p), '| siblings', await sibs(p), '| note', await hostNote(p));
  const r = await send(NEW, p, { food: 'Pasta', sibName: [after.sibling, '', ''], sibFood: [after.sibling ? 'Pasta' : '', '', ''], adults: after.adults }, mum.cookie);
  say('  reply:', r.to.split('?')[1]);
  say('  host after :', await answeredBy(p), '| siblings', await sibs(p), '| note', await hostNote(p));
}

say('\n[4] Mum answers with a brother, dad answers "yes" on his phone with the brother too, mum changes the food');
for (const [name, B] of [['deployed', OLD], ['reviewed', NEW]]) {
  const p = await party(B); const sib = { sibName: ['Ona', '', ''], sibFood: ['Pasta', '', ''] };
  const mum = await send(B, p, { parent: 'Marta', ...sib }); await send(B, p, { parent: 'Jordi', ...sib });
  const h = await page(B, `/en/party/${p.id}`, mum.cookie), s = /name="sibName"[^>]*value="([^"]*)"/.exec(h)?.[1] ?? '';
  await send(B, p, { food: 'Pasta', sibName: [s, '', ''], sibFood: [s ? 'Pasta' : '', '', ''] }, mum.cookie);
  say(`  ${name}: form shows brother ${JSON.stringify(s)}; after mum's change the list says`, await sibs(p, B), '|', await answeredBy(p, B));
}

say('\n[5] Double tap on Send: the same request twice with the same cookie');
{
  const p = await party(); const mum = await send(NEW, p, { parent: 'Marta', note: 'Milk' });
  const [a, b] = [await send(NEW, p, { food: 'Pasta' }, mum.cookie), await send(NEW, p, { food: 'Pasta' }, mum.cookie)];
  say('  name kept for the host?', await answeredBy(p), '|', a.to.split('?')[1], '|', b.to.split('?')[1]);
  const c = await send(NEW, p, { clearNote: '1' }, b.cookie), d = await send(NEW, p, { clearNote: '1' }, b.cookie);
  say('  remove note twice:', c.to.split('?')[1], 'then', d.to.split('?')[1], '| host note:', await hostNote(p));
}

say('\n[6] A phone that refuses cookies: is the family told the answer arrived?');
for (const [name, B] of [['deployed', OLD], ['reviewed', NEW]]) { const p = await party(B); const r = await send(B, p, {}); say(`  ${name}:`, (await page(B, new URL(r.to).pathname + new URL(r.to).search)).includes('data-testid="party-thanks"') ? 'thanks shown' : 'NO message'); }

say('\n[7] "Nut allergy", then "No allergies", then "Nut allergy" again');
{ const p = await party(); for (const n of ['Nut allergy', 'No allergies', 'Nut allergy']) await send(NEW, p, { note: n }); say('  host sees:', await hostNote(p)); }

say('\n[8] Privacy: what each kind of cookie shows on the public page and calendar');
{
  const p = await party(); const mum = await send(NEW, p, { parent: 'Marta', note: 'SECRET-NOTE' });
  const v = mum.cookie.split('=')[1], other = await party(), foreign = await send(NEW, other, {});
  const k = `kiddu_party_${p.id}=`;
  for (const [n, c, q] of [['none', '', ''], ['plain id', k + p.ids.Pau, ''], ['mum own', k + v, ''], ['mum + ?g', k + v, `?g=${p.ids.Pau}`], ['other child, same signature', k + v.replace(p.ids.Pau, p.ids.Ona), ''], ['other party signature', k + `${p.ids.Pau}.${foreign.cookie.split('.').pop()}`, ''], ['errors', '', '?err=note&note=kept&ok=yes'], ['array', '', '?err=food&err=note&g=a&g=b']]) {
    const h = await page(NEW, `/en/party/${p.id}${q}`, c); say(`  ${n}: note ${h.includes('SECRET-NOTE')}, parent ${h.includes('Marta')}, remove box ${h.includes('party-note-clear')}`);
  }
  const ics = await page(NEW, `/api/party/${p.id}/ics`); say('  calendar: note', ics.includes('SECRET-NOTE'), 'parent', ics.includes('Marta'));
  for (const u of [`/en/party/${p.id}/host`, `/en/party/${p.id}/k/wrongkey`, '/en/admin/parties', `/en/admin/parties/${p.id}`]) say(' ', u.replace(p.id, 'ID'), (await fetch(NEW + u)).status);
  say('  host POST without key', (await post(NEW, `/api/party/${p.id}/host`, { action: 'removeGuest', guest: p.ids.Pau })).status, '| cleanup without key', (await post(NEW, '/api/cleanup', {})).status);
  const other2 = await send(NEW, p, { typed: '', guest: 'new', newChild: ' PAU ' }); say('  typed " PAU " again:', other2.to.split('?')[1], '| note still there', (await hostNote(p)));
  say('  plain-id clear:', (await send(NEW, p, { clearNote: '1' }, k + p.ids.Pau)).to.split('?')[1], await hostNote(p));
}

say('\n[9] The version that is live now (0d72b38)');
{
  const p = await party(OLD); const mum = await send(OLD, p, { parent: 'Marta', note: 'SECRET-NOTE' }), thief = await send(OLD, p, {});
  for (const [n, c, q] of [['no cookie', '', ''], ['plain id', `kiddu_party_${p.id}=${p.ids.Pau}`, `?g=${p.ids.Pau}`], ['mum', mum.cookie, ''], ['stranger who answered blank', thief.cookie, '?ok=yes']]) { const h = await page(OLD, `/en/party/${p.id}${q}`, c); say(`  ${n}: note ${h.includes('SECRET-NOTE')}, parent ${h.includes('Marta')}`); }
  const ics = await page(OLD, `/api/party/${p.id}/ics`); say('  calendar: note', ics.includes('SECRET-NOTE'), '| host page without key', (await fetch(`${OLD}/en/party/${p.id}/host`)).status);
  for (const [n, B] of [['live', OLD], ['reviewed', NEW]]) { const q = await party(B); await send(B, q, { note: 'Severe nut allergy' }); await send(B, q, { note: 'I pick Pau up at 19:30' }); say(`  mum's allergy note, then dad's own note, ${n}: host sees`, await hostNote(q, B)); }
}
