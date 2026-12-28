// Round 4 probe, LOCAL ONLY: a real phone browser. node round4-browser.cjs http://localhost:3200 http://localhost:3201 (same store)
const { chromium, devices } = require('playwright');
const [NEW, OLD] = process.argv.slice(2);
for (const u of [NEW, OLD]) if (!/^http:\/\/localhost:\d+$/.test(u ?? '')) throw new Error('local servers only');
(async () => {
  const br = await chromium.launch(), phone = (o = {}) => br.newContext({ ...devices['Pixel 7'], locale: 'en-GB', ...o });
  const make = async (base) => {
    const c = await phone(); const r = await c.request.post(base + '/api/party', { multipart: { lang: 'en', honoree: 'Laia', date: '2027-01-15', time: '17:30', venue: 'Park', menu: 'Pizza\nPasta', children: 'Pau' }, maxRedirects: 0 });
    return { id: /party\/([\w-]+)\/host/.exec(r.headers().location)[1], c };
  };
  const row = async (p) => { const h = await p.c.newPage(); await h.goto(`${NEW}/en/party/${p.id}/host`); const t = (await h.locator('tr', { hasText: 'Pau' }).first().innerText()).replace(/\s+/g, ' '); await h.close(); return t; };
  const fill = async (g, f) => {
    if (f.child) await g.getByTestId('party-child').selectOption({ label: f.child });
    if (f.typed) { await g.getByTestId('party-child').selectOption('new'); await g.getByTestId('party-new-child').fill(f.typed); }
    await g.getByRole('radio', { name: "Yes, we'll be there" }).check();
    if (f.food) await g.getByTestId('party-food').selectOption(f.food);
    if (f.sib) { if (!(await g.getByTestId('party-sibling-name').first().isVisible())) await g.locator('.party-more summary').click(); await g.getByTestId('party-sibling-name').first().fill(f.sib[0]); await g.getByTestId('party-sibling-food').first().selectOption(f.sib[1]); }
    if (f.parent) await g.locator('#pp').fill(f.parent);
    if (f.note) await g.getByTestId('party-note').fill(f.note);
  };
  const done = (g) => g.waitForURL(/ok=|err=/);
  { // A: answered on the deployed site, deploy, same phone changes only the food
    const p = await make(OLD), c = await phone(), g = await c.newPage();
    await g.goto(`${OLD}/en/party/${p.id}`); await fill(g, { child: 'Pau', food: 'Pizza', sib: ['Ona', 'Pasta'], parent: 'Marta', note: 'Nut allergy' });
    await g.getByTestId('party-send').click(); await done(g); console.log('A host, before deploy :', await row(p));
    await g.goto(`${NEW}/en/party/${p.id}`); console.log('A child chosen:', await g.getByTestId('party-child').inputValue() !== '', '| brother in form:', JSON.stringify(await g.getByTestId('party-sibling-name').first().inputValue()), '| warning shown:', await g.locator('[data-testid=party-form] .alert').count());
    await fill(g, { food: 'Pasta' }); await g.getByTestId('party-send').click(); await done(g); console.log('A host, after change  :', await row(p), '|', g.url().split('?')[1]);
  }
  { // B: page opened on the deployed site before the deploy, sent after it
    const p = await make(OLD), c = await phone(), g = await c.newPage(); await g.goto(`${OLD}/en/party/${p.id}`);
    await fill(g, { child: 'Pau', food: 'Pizza', note: 'Nut allergy' });
    await g.evaluate((n) => { const f = document.querySelector('form[action$="/answer"]'); f.action = n + f.getAttribute('action'); }, NEW);
    await g.getByTestId('party-send').click(); await done(g); console.log('B old open page, new server:', await row(p), '|', g.url().split('?')[1]);
  }
  { // C: impatient double tap, slow network, same phone, name left empty the second time
    const p = await make(NEW), c = await phone(), g = await c.newPage(); let posts = 0; g.on('request', (r) => { if (r.method() === 'POST') posts++; });
    await g.goto(`${NEW}/en/party/${p.id}`); await fill(g, { child: 'Pau', food: 'Pizza', parent: 'Marta', note: 'Milk' }); await g.getByTestId('party-send').click(); await done(g);
    console.log('C first answer :', await row(p)); posts = 0;
    const cdp = await c.newCDPSession(g); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 1200, downloadThroughput: 1e6, uploadThroughput: 1e6 });
    await fill(g, { food: 'Pasta' }); const b = await g.getByTestId('party-send').boundingBox();
    await g.getByTestId('party-send').scrollIntoViewIfNeeded(); const q = await g.getByTestId('party-send').boundingBox();
    await g.mouse.click(q.x + 20, q.y + 10); await new Promise((r) => setTimeout(r, 700)); await g.mouse.click(q.x + 20, q.y + 10).catch(() => {});
    await new Promise((r) => setTimeout(r, 5000)); console.log('C after double tap:', await row(p), '| POSTs seen', posts);
  }
  { // D: what the check before sending does not catch
    for (const f of [{ typed: 'Biel P.', food: 'Pizza', note: 'Nut allergy' }, { child: 'Pau', food: 'Pizza', sib: ['Ona (2)', 'Pasta'], note: 'Nut allergy' }]) {
      const p = await make(NEW), g = await (await phone()).newPage(); await g.goto(`${NEW}/en/party/${p.id}`); await fill(g, f); await g.getByTestId('party-send').click(); await done(g);
      console.log('D', f.typed ?? f.sib[0], '→', g.url().split('?')[1], '| note left in form:', JSON.stringify(await g.getByTestId('party-note').inputValue()), '|', (await g.locator('[data-testid=party-form] .alert').allInnerTexts()).join(' / '));
    }
    const p = await make(NEW), g = await (await phone()).newPage(); await g.goto(`${NEW}/en/party/${p.id}`); await fill(g, { child: 'Pau', note: 'Nut allergy' }); await g.getByTestId('party-send').click();
    await g.getByTestId('party-error').waitFor(); console.log('D no food → stays, note kept:', await g.getByTestId('party-note').inputValue());
  }
  { // E: 320px Catalan, long notes on the host page and all new messages on the invitation
    const p = await make(NEW); const c = await phone({ viewport: { width: 320, height: 640 } }); await c.addCookies(await p.c.cookies());
    for (const n of ['a', 'b', 'c', 'd']) { const g = await (await phone()).newPage(); await g.goto(`${NEW}/en/party/${p.id}`); await fill(g, { child: 'Pau', food: 'Pizza', note: n.repeat(300) }); await g.getByTestId('party-send').click(); await done(g); }
    const g = await c.newPage();
    for (const u of [`/ca/party/${p.id}/host`, `/ca/party/${p.id}?err=note`, `/ca/party/${p.id}?err=food`, `/ca/party/${p.id}?ok=yes&note=kept`]) { await g.goto(NEW + u); console.log('E', u.replace(p.id, 'ID'), 'page width', await g.evaluate(() => document.documentElement.scrollWidth), 'of 320'); }
  }
  await br.close();
})();
