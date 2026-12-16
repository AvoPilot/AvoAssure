/* Check: the live Fit Check against "your" D365, through the live recorder.
   A stand-in plays Microsoft Entra ID (token), the D365 OData endpoints, the D365 screens (the D365 mock)
   and a Microsoft Learn release-notes page. Discovery reads the entities, the run executes real browser
   tests and classifies each result, secrets never reach saved state, release notes load and map, and the
   affected tests run on the "updated" sandbox. */
const ROOT = require('path').resolve(__dirname, '..');
const http = require('http'); const fs = require('fs');
const { chromium } = require('playwright');
const MOCK = fs.readFileSync(ROOT + '/mock/d365.html');
const seen = { token: 0, secret: '', data: [] };
const DATA = {
  LegalEntities: [{ LegalEntityId: 'USMF', Name: 'Contoso Entertainment System USA' }, { LegalEntityId: 'DEMF', Name: 'Contoso Germany' }],
  CustomersV3: [{ CustomerAccount: 'US-002', CustomerGroupId: '10', SalesCurrencyCode: 'USD', OnHoldStatus: 'No', OrganizationName: 'Stand-in Two', dataAreaId: 'usmf' }, { CustomerAccount: 'US-001', CustomerGroupId: '10', SalesCurrencyCode: 'USD', OnHoldStatus: 'No', dataAreaId: 'usmf' },
    { CustomerAccount: 'US-003', CustomerGroupId: '20', SalesCurrencyCode: 'EUR', OnHoldStatus: 'No', dataAreaId: 'usmf' }, { CustomerAccount: 'US-004', CustomerGroupId: '20', SalesCurrencyCode: 'USD', OnHoldStatus: 'All', dataAreaId: 'usmf' }],
  FeatureManagementStates: [{ Name: 'Vendor invoice automation', IsEnabled: true }, { Name: 'Global inventory accounting', IsEnabled: false }],
  WorkflowConfigurations: [{ Name: 'Purchase order approval', TemplateName: 'PurchTableTemplate', IsActive: 'Yes', dataAreaId: 'usmf' }],
  VendorsV2: [{ VendorAccountNumber: 'US-101', VendorGroupId: '10', dataAreaId: 'usmf' }],
  ReleasedProductsV2: [{ ItemNumber: 'D0001', dataAreaId: 'usmf' }, { ItemNumber: '1000', dataAreaId: 'usmf' }],
  Warehouses: [{ WarehouseId: '11', dataAreaId: 'usmf' }, { WarehouseId: '13', dataAreaId: 'usmf' }]
};
const NOTES = `<html><head><title>What's new or changed</title></head><body><main><h1>What's new or changed in version 10.0.99 (test)</h1><table><tr><th>Module</th><th>Feature name</th><th>More information</th></tr>
<tr><td>Sales and marketing</td><td>Sales order header validation for requested ship date</td><td>Earlier dates are refused.</td></tr>
<tr><td>Warehouse management</td><td>Warehouse app layout refresh</td><td>Mobile screens.</td></tr>
<tr><td>Project management</td><td>Project timesheet reminders</td><td>Email reminders.</td></tr></table></main></body></html>`;
const stub = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && /\/oauth2\/v2\.0\/token$/.test(u.pathname)) { let b = ''; req.on('data', d => b += d); req.on('end', () => { seen.token++; seen.secret = new URLSearchParams(b).get('client_secret'); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ access_token: 'tok' })); }); return; }
  if (u.pathname.startsWith('/data/')) { const ent = u.pathname.slice(6); seen.data.push(ent); if (req.headers.authorization !== 'Bearer tok') { res.writeHead(401); return res.end('{}'); } if (!DATA[ent]) { res.writeHead(404); return res.end('{}'); } res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ value: DATA[ent] })); }
  if (u.pathname === '/notes') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(NOTES); }
  res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(MOCK);
});
(async () => {
  await new Promise(r => stub.listen(8799, r));
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.g/, r => r.abort());
  await p.goto('http://localhost:8080/avo-test.html'); await p.waitForTimeout(500);
  await p.click('[data-act="demo-user"] >> nth=0'); await p.fill('input[type=password]', 'avoassure'); await p.click('[data-act="login"]'); await p.waitForTimeout(800);
  await p.evaluate(() => { st.settings = st.settings || {}; st.settings.bridgePort = 47199; st.d5fast = true; save() });
  const tap = async sel => { await p.waitForSelector(sel); await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await p.click(sel); await p.waitForTimeout(200); };
  const txt = async sel => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ');
  const conn = async (k, v) => { await p.fill(`[data-d5="conn"][data-v="${k}"]`, v); await p.dispatchEvent(`[data-d5="conn"][data-v="${k}"]`, 'change'); };
  await p.click('#engBtn'); await p.waitForTimeout(300); await tap('[data-act="hub-tab"][data-v="system"]');
  await tap('[data-act="d5l-mode"][data-v="live"]');
  await conn('name', 'Contoso UAT (stand-in)'); await conn('url', 'http://localhost:8799'); await conn('le', 'USMF'); await conn('tenant', 'tenant-1'); await conn('clientId', 'client-1'); await conn('user', 'demo');
  await tap('[data-act="d5l-discover"]'); if (!/Enter the tenant ID, client ID and client secret/.test(await txt('.d5wrap'))) fail('secret required');
  await p.fill('#d5Secret', 'S3CRET-value'); await p.fill('#d5Pw', 'Pw-123');
  await tap('[data-act="d5l-discover"]'); await p.waitForSelector('.d6feat', { timeout: 30000 }).catch(async () => console.log('DISCOVER ERROR', await p.evaluate(() => st.d5.ui.connErr)));
  const cfg = await p.evaluate(() => ({ on: st.d5.profile.featuresOn, off: st.d5.profile.featuresOff, known: st.d5.profile.featuresKnown, wf: st.d5.profile.wfList.map(x => x.name + ':' + x.active), ns: st.d5.profile.numberSequences }));
  console.log('CONFIG', JSON.stringify(cfg));
  if (cfg.on.join() !== 'Vendor invoice automation' || cfg.off.join() !== 'Global inventory accounting' || !cfg.known || cfg.wf.join() !== 'Purchase order approval:true' || cfg.ns !== null) fail('live configuration read: features and workflows; number sequences reported as not readable');
  if (!/Purchase order approval/.test(await txt('.d5wrap'))) fail('workflows shown');
  await tap('[data-act="hub-tab"][data-v="fit"]');
  for (const id of ['P2P', 'R2R', 'L2O', 'C2R']) { await tap(`[data-d5="fproc"][value="${id}"]`); }
  const disc = await p.evaluate(() => st.d5.profile); console.log('DISCOVERY', JSON.stringify({ le: disc.legalEntities, c: disc.master.customers, i: disc.master.items, wh: disc.master.defaultWarehouse, read: disc.read.map(r => r.entity + ':' + r.status) }));
  if (seen.secret !== 'S3CRET-value' || disc.legalEntities.join() !== 'DEMF,USMF' || disc.master.customers[0] !== 'US-001' || disc.read.find(r => r.entity === 'InventWarehouseOnHandV2').status !== 'not available') fail('discovery reads the entities');
  if (!/Run 8 tests on your sandbox/.test(await txt('[data-act="d5l-run"]'))) fail('only the chosen process runs');
  await tap('[data-act="d5l-run"]');
  for (let i = 0; i < 90; i++) { await p.waitForTimeout(5000); const ok = await p.$('.d5fit'); const dbg = await p.evaluate(() => { const L = st.d5.ui.lrun; const w = L && st.workspaces[L.ws]; const r = w && (w.runs || []).find(x => x.id === L.run); return { step: st.d5.ui.fitStep, err: st.d5.ui.connErr, run: r && { state: r.state, error: r.error, jobs: r.jobs.map(j => j.state).join(',') } } }); if (i % 6 === 5) console.log('WAIT', JSON.stringify(dbg)); if (ok) break; }
  await p.waitForSelector('.d5fit', { timeout: 5000 });
  const fit = await p.evaluate(() => ({ live: st.d5.fit.live, n: st.d5.fit.results.length, c: st.d5.fit.counts, sample: st.d5.fit.results.slice(0, 3).map(r => r.id + ':' + r.cause + ':' + r.msg.slice(0, 70)) }));
  console.log('LIVE FIT', JSON.stringify(fit));
  if (!fit.live || fit.n !== 8 || Object.values(fit.c).reduce((a, x) => a + x, 0) !== 8) fail('live run classifies every test');
  const saved = await p.evaluate(() => JSON.stringify(localStorage)); if (/S3CRET-value|Pw-123/.test(saved)) fail('secrets must never be saved');
  await tap('[data-act="d5-fit-accept"]'); await p.selectOption('[data-d5="bws"]', 'new'); await p.dispatchEvent('[data-d5="bws"]', 'change'); await tap('[data-act="d5-build-go"]');
  const built = await p.evaluate(() => { const w = st.workspaces[st.d5.imported.ws]; const c = w.author.cases.find(x => x.d5Key === 'O2C-03'); const t = w.author.tables.find(x => x.id === c.table); return { n: w.author.cases.filter(x => x.d5Key).length, cust: t.rows[0].v['Customer account'], item: t.rows[0].v['Item number'] } });
  console.log('BUILT', JSON.stringify(built)); if (built.n !== 8 || built.cust !== 'US-001') fail('test cases use the discovered data');
  /* test data through the D365 APIs */
  await tap('[data-act="hub-tab"][data-v="data"]'); await p.fill('#d6Ask', 'Add 2 more customers'); await tap('[data-act="d6-ask"]');
  await p.waitForFunction(() => st.d5.ui.dres || st.d5.ui.derr, null, { timeout: 30000 });
  const td = await p.evaluate(() => ({ err: st.d5.ui.derr, res: st.d5.ui.dres && st.d5.ui.dres.added, rows: (() => { const w = st.workspaces[st.d5.imported.ws]; const t = w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === 'O2C-01').table); return t.rows.map(r => r.v['Customer account'] + '/' + r.v['Currency'] + (r.d6 && r.d6.live ? '/live' : '')) })() }));
  console.log('TEST DATA', JSON.stringify(td));
  if (td.rows.join() !== 'US-001/USD,US-002/USD/live,US-003/EUR/live' || !seen.data.filter(x => x === 'CustomersV3').length) fail('customers read through the API, checked and mapped (US-004 on hold left out)');
  if (/Stand-in Two/.test(await p.evaluate(() => JSON.stringify(localStorage)))) fail('records from D365 stay in memory');
  /* release notes from a Learn page, mapped and checked */
  await tap('[data-act="hub-tab"][data-v="impact"]'); await tap('[data-act="d5l-notes-open"]'); await p.fill('#d5NotesUrl', 'http://localhost:8799/notes'); await tap('[data-act="d5l-notes-fetch"]'); await p.waitForTimeout(800);
  const labs = await p.$$eval('.d5ich', a => a.map(x => x.querySelector('.d5ilab').textContent + ': ' + x.querySelector('b').textContent)); console.log('NOTES', labs.join(' | '));
  if (!labs.some(x => /^To check: Sales order header validation/.test(x)) || !labs.some(x => /^Please review: Warehouse app/.test(x)) || !labs.some(x => /^Not relevant to you: Project timesheet/.test(x))) fail('release notes mapped');
  await tap('[data-act="d5l-imprun"]'); for (let i = 0; i < 200; i++) { await p.waitForTimeout(2000); if (await p.evaluate(() => st.d5.impact.run && st.d5.impact.run.live)) break; }
  await p.waitForTimeout(500); const after = await p.$$eval('.d5ich', a => a.map(x => x.querySelector('.d5ilab').textContent + ': ' + x.querySelector('b').textContent)); console.log('CHECKED', after[0], '|', after[1]);
  if (!after.some(x => /^(Changes confirmed|No change found): Sales order header/.test(x))) fail('affected tests run on the updated sandbox');
  console.log('ERRORS', JSON.stringify(errs)); if (errs.length) fail('page errors');
  if (!process.exitCode) console.log('D365 LIVE OK');
  await b.close(); stub.close();
})();
