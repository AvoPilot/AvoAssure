/* Check: the live Fit Check against "your" D365, through the live recorder.
   A stand-in plays Microsoft Entra ID (token), the D365 OData endpoints, the D365 screens (the D365 mock)
   and a Microsoft Learn release-notes page. Discovery reads the entities, the run executes real browser
   tests and classifies each result, secrets never reach saved state, release notes load and map, and the
   affected tests run on the "updated" sandbox. The flow runs through the admin panel and an expert's
   project; test data and a free-form request (through a stand-in LLM) fill Author's test data. */
const ROOT = require('path').resolve(__dirname, '..');
const http = require('http'); const fs = require('fs');
const { chromium } = require('playwright');
const MOCK = fs.readFileSync(ROOT + '/mock/d365.html');
const seen = { token: 0, secret: '', data: [], llm: [] };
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
  if (req.method === 'POST' && u.pathname === '/llm/chat/completions') { let b = ''; req.on('data', d => b += d); req.on('end', () => { const j = JSON.parse(b); const q = j.messages[j.messages.length - 1].content; seen.llm.push({ auth: req.headers.authorization, model: j.model, q });
    const out = /buyer/.test(q) ? '{"verb":"add","kind":"cust","n":1,"neg":false}' : /test/i.test(q) ? 'OK' : '{"kind":null}'; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ model: j.model, choices: [{ message: { content: out } }] })); }); return; }
  if (u.pathname === '/notes') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(NOTES); }
  res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(MOCK);
});
(async () => {
  await new Promise(r => stub.listen(8799, r));
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/fonts\.g/, r => r.abort());
  await p.goto('http://localhost:8080/avo-test.html'); await p.waitForTimeout(500);
  const tap = async sel => { await p.waitForSelector(sel); await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await p.click(sel); await p.waitForTimeout(200); };
  const tap0 = async sel => { await p.waitForSelector(sel); await p.click(sel); await p.waitForTimeout(200); };
  await tap0('[data-act="d7-lg-admin"]'); await p.fill('#lgEmail', 'admin@contoso.com'); await p.fill('#lgPw', 'avoassure'); await p.click('[data-act="login"]'); await p.waitForTimeout(800);
  await p.evaluate(() => { st.settings = st.settings || {}; st.settings.bridgePort = 47199; st.d5fast = true; D5S().ui.fprocs = ['O2C']; save() });
  const txt = async sel => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ');
  const conn = async (k, v) => { await p.fill(`[data-d5="conn"][data-v="${k}"]`, v); await p.dispatchEvent(`[data-d5="conn"][data-v="${k}"]`, 'change'); };
  if (!(await p.$('.d7adm'))) fail('admin panel');
  await tap('[data-act="d7-adm"][data-v="ov"]'); await tap('[data-act="d5l-mode"][data-v="live"]');
  await conn('name', 'Contoso UAT (stand-in)'); await conn('url', 'http://localhost:8799'); await conn('le', 'USMF'); await conn('tenant', 'tenant-1'); await conn('clientId', 'client-1'); await conn('user', 'demo');
  await tap('[data-act="d7-connect"]'); if (!/Enter the tenant ID, client ID and client secret/.test(await txt('.d7body'))) fail('secret required');
  await p.fill('#d5Secret', 'S3CRET-value'); await p.fill('#d5Pw', 'Pw-123');
  await tap('[data-act="d7-connect"]');
  for (let i = 0; i < 90; i++) { await p.waitForTimeout(5000); const dbg = await p.evaluate(() => ({ fit: !!(st.d5.fit && st.d5.fit.live), err: st.d5.ui.connErr, lrun: !!st.d5.ui.lrun })); if (i % 6 === 5) console.log('WAIT', JSON.stringify(dbg)); if (dbg.fit && !dbg.lrun) break; if (dbg.err && !dbg.lrun) { console.log('RUN ERROR', dbg.err); break; } }
  await p.evaluate(() => render()); await p.waitForSelector('.d7ready', { timeout: 5000 });
  const cfg = await p.evaluate(() => ({ on: st.d5.profile.featuresOn, off: st.d5.profile.featuresOff, known: st.d5.profile.featuresKnown, wf: st.d5.profile.wfList.map(x => x.name + ':' + x.active), ns: st.d5.profile.numberSequences }));
  console.log('CONFIG', JSON.stringify(cfg));
  if (cfg.on.join() !== 'Vendor invoice automation' || cfg.off.join() !== 'Global inventory accounting' || !cfg.known || cfg.wf.join() !== 'Purchase order approval:true' || cfg.ns !== null) fail('live configuration read: features and workflows; number sequences reported as not readable');
  const disc = await p.evaluate(() => st.d5.profile); console.log('DISCOVERY', JSON.stringify({ le: disc.legalEntities, c: disc.master.customers, read: disc.read.map(r => r.entity + ':' + r.status) }));
  if (seen.secret !== 'S3CRET-value' || disc.legalEntities.join() !== 'DEMF,USMF' || disc.master.customers[0] !== 'US-001' || disc.read.find(r => r.entity === 'InventWarehouseOnHandV2').status !== 'not available') fail('discovery reads the entities');
  const fit = await p.evaluate(() => ({ live: st.d5.fit.live, n: st.d5.fit.results.length, c: st.d5.fit.counts, acc: st.d5.ui.accepted === st.d5.fit.fp, sample: st.d5.fit.results.slice(0, 3).map(r => r.id + ':' + r.cause + ':' + r.msg.slice(0, 70)) }));
  console.log('LIVE FIT', JSON.stringify(fit), '|', (await txt('.d7ready')).slice(0, 80));
  if (!fit.live || fit.n !== 8 || Object.values(fit.c).reduce((a, x) => a + x, 0) !== 8 || !fit.acc) fail('headless run classifies every test and gives readiness');
  await tap('[data-act="d7-adm"][data-v="kh"]'); await tap('[data-act="d7-kh"][data-v="cfg"]'); if (!/Purchase order approval/.test(await txt('.d7body'))) fail('workflows shown in the Knowledge Hub');
  /* release notes: watched page, checked through the agent, new notes announced */
  await tap('[data-act="d7-adm"][data-v="ov"]'); await tap('[data-act="d7-notes-edit"]'); await p.fill('#d7NotesUrl', 'http://localhost:8799/notes'); await tap('[data-act="d7-notes-add"]');
  await p.waitForSelector('.d7new', { timeout: 30000 }).catch(() => { }); const nn = (await p.$('.d7new')) ? await txt('.d7new') : ''; console.log('NOTIFY', nn);
  if (!/New release notes: .*3 changes, 2 touch your processes/.test(nn)) fail('new release notes announced');
  const labs = await p.$$eval('.d5ich', a => a.map(x => x.querySelector('.d5ilab').textContent + ': ' + x.querySelector('b').textContent)); console.log('NOTES', labs.join(' | '));
  if (!labs.some(x => /^To check: Sales order header validation/.test(x)) || !labs.some(x => /^Please review: Warehouse app/.test(x)) || !labs.some(x => /^Not relevant to you: Project timesheet/.test(x))) fail('release notes mapped');
  await tap('[data-act="d7-notes-check"]'); await p.waitForTimeout(1500); if (await p.evaluate(() => st.d5.ui.nwBusy)) await p.waitForTimeout(3000);
  await tap('[data-act="d7-notes-seen"]'); await tap('[data-act="d7-notes-check"]'); await p.waitForFunction(() => !D5S().ui.nwBusy, null, { timeout: 30000 }); if (await p.$('.d7new')) fail('unchanged notes are not announced again');
  await tap('[data-act="d5l-imprun"]'); for (let i = 0; i < 200; i++) { await p.waitForTimeout(2000); if (await p.evaluate(() => st.d5.impact.run && st.d5.impact.run.live)) break; }
  await p.waitForTimeout(500); await p.evaluate(() => render()); const after = await p.$$eval('.d5ich', a => a.map(x => x.querySelector('.d5ilab').textContent + ': ' + x.querySelector('b').textContent)); console.log('CHECKED', after[0], '|', after[1]);
  if (!after.some(x => /^(Changes confirmed|No change found): Sales order header/.test(x))) fail('affected tests run on the updated sandbox');
  /* bring your own LLM, through the agent */
  await tap('[data-act="d7-adm"][data-v="llm"]'); await p.selectOption('[data-d7="llm"][data-v="provider"]', 'compatible');
  for (const [k, v] of [['endpoint', 'http://localhost:8799/llm'], ['model', 'stand-in-model']]) { await p.fill(`[data-d7="llm"][data-v="${k}"]`, v); await p.dispatchEvent(`[data-d7="llm"][data-v="${k}"]`, 'change'); }
  await p.check('[data-d7="llm"][data-v="enabled"]'); await p.dispatchEvent('[data-d7="llm"][data-v="enabled"]', 'change'); await p.fill('#d7LlmKey', 'LLM-KEY-9'); await tap('[data-act="d7-llm-save"]');
  await p.fill('#d7LlmKey', ''); await tap('[data-act="d7-llm-test"]'); await p.waitForFunction(() => !D5S().ui.llmBusy, null, { timeout: 30000 }); await p.waitForTimeout(200);
  const lt = await txt('.d7body'); if (!/Connected to stand-in-model/.test(lt) || !seen.llm.length || seen.llm[0].auth !== 'Bearer LLM-KEY-9') fail('LLM connection test through the agent');
  const saved = await p.evaluate(() => JSON.stringify(localStorage)); if (/S3CRET-value|Pw-123|LLM-KEY-9/.test(saved)) fail('secrets must never be saved');
  /* expert: project, plan, author with test data from the APIs */
  await tap('[data-act="umenu"]'); await tap('[data-act="signout"]'); await tap0('[data-act="d7-lg-user"]');
  await p.fill('#lgEmail', 'sanjeev@contoso.com'); await p.fill('#lgPw', 'avoassure'); await p.click('[data-act="login"]'); await p.waitForTimeout(800);
  await p.fill('#d7PName', 'UAT regression'); await p.dispatchEvent('#d7PName', 'input'); await p.click('[data-d7="mod"][value="scm"] + .d7chk'); await p.waitForTimeout(200); await tap('[data-act="d7-create"]');
  const built = await p.evaluate(() => { const w = st.workspaces[st.ws]; const c = w.author.cases.find(x => x.d5Key === 'O2C-03'); const t = w.author.tables.find(x => x.id === c.table); return { n: w.author.cases.filter(x => x.d5Key).length, cust: t.rows[0].v['Customer account'], env: (w.envs || []).length } });
  console.log('BUILT', JSON.stringify(built)); if (built.n !== 8 || built.cust !== 'US-001') fail('project tests use the discovered data');
  await tap('[data-act="d7-approve"]'); await tap('[data-act="a-tab"][data-v="data"]');
  await p.evaluate(() => { const w = st.workspaces[st.ws]; w.author.tblSel = w.author.cases.find(c => c.d5Key === 'O2C-01').table; save(); render() });
  const ask = async q => { await p.fill('#tPrompt', q); await tap('[data-act="t-prompt"]'); await p.waitForFunction(() => !D5S().ui.tbusy, null, { timeout: 60000 }); await p.waitForTimeout(200); return (await p.$('.d7tmsg')) ? txt('.d7tmsg') : '' };
  const r1 = await ask('Add 1 more customer'); const r2 = await ask('we need another buyer for this test please');
  const rows = await p.evaluate(() => { const w = st.workspaces[st.ws]; const t = w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === 'O2C-01').table); return t.rows.map(r => r.v['Customer account'] + '/' + r.v['Currency'] + (r.d6 && r.d6.live ? '/live' : '')) });
  console.log('TEST DATA', r1, '|', r2, '|', rows.join(','));
  if (rows.join() !== 'US-001/USD,US-002/USD/live,US-003/EUR/live' || !seen.data.filter(x => x === 'CustomersV3').length) fail('customers read through the API, checked and mapped (US-004 on hold left out)');
  if (!seen.llm.some(x => /another buyer/.test(x.q))) fail('free-form request understood by the LLM; values still from D365');
  if (/Stand-in Two/.test(await p.evaluate(() => JSON.stringify(localStorage)))) fail('records from D365 stay in memory');
  console.log('ERRORS', JSON.stringify(errs)); if (errs.length) fail('page errors');
  if (!process.exitCode) console.log('D365 LIVE OK');
  await b.close(); stub.close();
})();
