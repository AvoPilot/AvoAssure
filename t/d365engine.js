/* Check: D365 edition. Admin panel (separate admin sign-in on the same address): Knowledge Hub with
   business rules and live configuration, Overview that connects, runs the Fit Check headless and shows
   readiness and release impact, user management, versions and audit, bring your own LLM.
   Experts create a project with modules and go through Plan, Author, Execute and Insights; test data is
   asked for in Author and comes from D365 records that pass their checks. */
const ROOT = require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
(async () => {
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const shot = process.argv.includes('--shots');
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/jszip/, r => r.fulfill({ path: ROOT + '/avo/static/jszip.min.js', contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort());
  await p.goto('file://' + ROOT + '/b/pailot.html'); await p.waitForTimeout(500);
  const txt = async sel => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ');
  const tap = async sel => { await p.waitForSelector(sel, { timeout: 10000 }); await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await p.click(sel); await p.waitForTimeout(150); };
  const S = async n => { if (shot) await p.screenshot({ path: ROOT + '/t/d7_' + n + '.png', fullPage: true }); };
  const toast = async () => (await p.locator('#toast').innerText()).replace(/\s+/g, ' ');
  const signIn = async (email, admin) => {
    if (admin !== !!(await p.$('.d7admlg'))) await tap(admin ? '[data-act="d7-lg-admin"]' : '[data-act="d7-lg-user"]');
    await p.fill('#lgEmail', email); await p.fill('#lgPw', 'pailot'); await p.click('[data-act="login"]'); await p.waitForTimeout(900); await p.evaluate(() => { st.d5fast = true }); };
  const signOut = async () => { await tap('[data-act="umenu"]'); await tap('[data-act="signout"]'); await p.waitForTimeout(300); };

  /* 1. one address, two sign-ins */
  const userAcc = await p.$$eval('.dac small', a => a.map(x => x.textContent)); console.log('USER SIGN-IN', userAcc.join(','));
  if (userAcc.includes('Admin') || !userAcc.includes('Expert')) fail('user sign-in lists experts only');
  await signIn('sanjeev@contoso.com', true);
  if (!/doesn’t have admin rights/.test(await txt('.lg-err'))) fail('an expert cannot use the admin sign-in');
  if (!/#admin$/.test(p.url())) fail('admin sign-in keeps the same address (#admin)');
  await signIn('admin@contoso.com', true);
  if (!(await p.$('.d7adm'))) fail('admin lands in the admin panel');
  const nav = await p.$$eval('.d7nav button', a => a.map(x => x.innerText.replace(/\s+/g, ' ').trim().replace(/^\d /, '').replace(/ \d+$/, '')));
  console.log('ADMIN NAV', nav.join(' | '));
  if (nav.join('|') !== 'Overview|Knowledge Hub|User management|Versions and audit|Bring your own LLM|RSAT migration') fail('admin panel sections in order');
  for (const id of ['hubBtn', 'engBtn', 'migBtn']) if (await p.isVisible('#' + id)) fail(id + ' hidden in the D365 edition');

  if (!(await p.$('.d7nav button.on[data-v="ov"]'))) fail('the console opens on Overview');
  /* 2. Knowledge Hub: standard knowledge in the background, two inputs */
  await tap('[data-act="d7-adm"][data-v="kh"]');
  const specFile = ROOT + '/t/_spec.txt'; require('fs').writeFileSync(specFile, 'Sales orders must use the sales channel of the customer. Credit checks run before confirmation. Contact jane.doe@contoso.com for questions.');
  await p.setInputFiles('#d7SpecFile', specFile); await p.waitForFunction(() => !D5S().ui.specBusy && (st.hubKnow || []).some(k => k.file === '_spec.txt'), null, { timeout: 10000 }); require('fs').unlinkSync(specFile);
  const spec = await p.evaluate(() => st.hubKnow.find(k => k.file === '_spec.txt')); console.log('SPEC', spec.title, spec.rules, spec.redacted);
  if (spec.scope !== 'org' || /jane\.doe/.test(spec.text) || !/_spec/.test(await txt('.d7specs'))) fail('specification uploaded as organization knowledge, personal data removed');
  const kh = await txt('.d7body'); if (!/Avo already knows standard Dynamics 365: 5 business processes and 22 tests/.test(kh) || await p.$('.d5pcard')) fail('standard knowledge stays in the background');
  await tap('[data-act="d5-rule-sample"]'); await tap('[data-act="d5-rule-read"]');
  const rules = await p.$$eval('.d5rule', a => a.map(x => x.querySelector('.d5stmt').innerText)); console.log('RULES', rules.length);
  if (rules.length !== 4 || !/1 sentence didn’t match/.test(await txt('.d7body'))) fail('four rules read from the sample; the travel sentence is left out');
  const br1 = '.d5rule[data-rid="BR-001"]';
  const checks = await p.$$eval(br1 + ' .d5chk', a => a.map(x => x.innerText.replace(/\s+/g, ' ')));
  if (!/50,000 USD → Confirmation allowed/.test(checks[0]) || !/50,000.01 USD → Confirmation blocked until Finance Manager approves/.test(checks[1])) fail('boundary checks');
  if (!/Conflicts with/.test(await txt(br1))) fail('conflict between thresholds');
  await tap(br1 + ' [data-act="d5-rule-approve"]'); if (!/Add the rule owner/.test(await toast())) fail('owner needed before approval');
  await p.fill(br1 + ' .d5own', 'Head of Procurement'); await p.dispatchEvent(br1 + ' .d5own', 'change'); await tap(br1 + ' [data-act="d5-rule-approve"]');
  if (!/Active/.test(await txt(br1))) fail('rule approved and active');
  const br4 = '.d5rule[data-rid="BR-004"]'; await p.fill(br4 + ' .d5own', 'CFO'); await p.dispatchEvent(br4 + ' .d5own', 'change'); await tap(br4 + ' [data-act="d5-rule-approve"]');
  if (!/Conflicts with active BR-001/.test(await toast())) fail('conflicting rule cannot be approved');
  await tap('[data-act="d7-kh"][data-v="cfg"]'); if (!/Connect Dynamics 365 first/.test(await txt('.d7body'))) fail('live configuration waits for the connection');
  await S('1_kh');

  /* 3. Overview: connect, headless Fit Check, readiness */
  await tap('[data-act="d7-adm"][data-v="ov"]'); await p.selectOption('select[data-d5="conn"]', 'production'); await tap('[data-act="d7-connect"]');
  if (!/Production is refused/.test(await txt('.d7body'))) fail('production refused');
  await p.selectOption('select[data-d5="conn"]', 'sandbox'); await tap('[data-act="d7-connect"]'); await p.waitForSelector('.d7ready', { timeout: 15000 });
  const fit = await p.evaluate(() => ({ c: st.d5.fit.counts, fp: st.d5.fit.fp, acc: st.d5.ui.accepted === st.d5.fit.fp, diffs: st.d5.layer.diffs.length })); console.log('FIT', JSON.stringify(fit));
  if (JSON.stringify(fit.c) !== JSON.stringify({ ok: 14, data: 1, config: 1, custom: 4, blocked: 1, avo: 1 })) fail('fit classification');
  if (!fit.acc || fit.diffs !== 3) fail('result used for projects: 3 customisations recorded');
  const ready = await txt('.d7ready'); console.log('READINESS', ready.slice(0, 90)); if (!/82% ready/.test(ready) || !/18 of 22 standard tests run on your system/.test(ready)) fail('readiness score');
  const procRows = await p.$$eval('.d7ptbl tr', a => a.map(x => x.innerText.replace(/\s+/g, ' '))); console.log('PROCESSES', procRows.join(' | '));
  if (procRows.length !== 5 || !/Order to cash 88% Ready/.test(procRows[0]) || !/Record to report 67% Needs attention 1 needs setup/.test(procRows[2])) fail('readiness by business process');
  await tap('[data-act="d7-rerun"]'); await p.waitForSelector('.d7ready', { timeout: 15000 }); const fp2 = await p.evaluate(() => st.d5.fit.fp); if (fp2 !== fit.fp) fail('same inputs, same fingerprint');
  await S('2_overview');

  /* 4. Live configuration in the Knowledge Hub */
  await tap('[data-act="d7-adm"][data-v="kh"]'); await tap('[data-act="d7-kh"][data-v="cfg"]');
  const cfg = await txt('.d7body'); if (!/Purchase order approval starts at 25,000 USD/.test(cfg) || !/Vendor invoice automation/.test(cfg)) fail('live configuration shown');

  /* 5. Release impact in Overview */
  await tap('[data-act="d7-adm"][data-v="ov"]');
  const lab = async () => p.$$eval('.d5ich', a => a.map(x => x.querySelector('.d5ilab').textContent + ': ' + x.querySelector('b').textContent));
  const l0 = await lab(); console.log('IMPACT', l0.join(' | '));
  if (l0.filter(x => /^To check/.test(x)).length !== 5 || !l0.includes('Please review: New workspace for customer credit and collections') || !l0.includes('Not relevant to you: Global inventory accounting preview is deprecated')) fail('impact labels');
  if (!/Vendor invoice automation is on in Avo demo sandbox/.test(await txt('.d7imp'))) fail('live configuration as evidence');
  await tap('[data-act="d5-imp-run"]'); const l1 = await lab(); if (l1.filter(x => /^Changes confirmed/.test(x)).length !== 3) fail('three changes confirmed on the updated sandbox');
  for (const id of ['A1', 'A3', 'A7']) await tap(`[data-act="d5-imp-accept"][data-v="${id}"]`);
  await tap('[data-act="d5-imp-review"][data-v="A5"]'); const v = await txt('.d5verdict h2'); console.log('VERDICT', v); if (v !== 'Ready') fail('ready after accepting and reviewing');
  await tap('[data-act="d7-notes-edit"]'); if (!(await p.$('#d7NotesUrl'))) fail('release notes source can be set');

  /* 6. User management */
  await tap('[data-act="d7-adm"][data-v="users"]');
  await p.fill('#d7NewName', 'Nina Patel'); await p.fill('#d7NewEmail', 'nina@contoso.com'); await p.selectOption('#d7NewRole', 'expert'); await tap('[data-act="d7-u-add"]');
  const nina = await p.evaluate(() => st.users.find(u => u.email === 'nina@contoso.com')); if (!nina || nina.roles.join() !== 'expert') fail('user added as Expert');
  await tap(`[data-act="d7-u-edit"][data-v="${nina.id}"]`); await p.selectOption(`[data-d7u="${nina.id}"]`, 'admin'); await tap(`[data-act="d7-u-save"][data-v="${nina.id}"]`);
  if ((await p.evaluate(id => st.users.find(u => u.id === id).roles.join(), nina.id)) !== 'admin') fail('role changed to Admin');
  if (await p.$('[data-act="d7-u-del"][data-v="u0"]')) fail('you cannot delete yourself');
  await tap(`[data-act="d7-u-del"][data-v="${nina.id}"]`); if (await p.evaluate(id => !st.users.some(u => u.id === id), nina.id)) fail('delete asks to confirm');
  await tap(`[data-act="d7-u-del2"][data-v="${nina.id}"]`); if (await p.evaluate(id => st.users.some(u => u.id === id), nina.id)) fail('user deleted');
  await S('3_users');

  /* 7. Versions and audit */
  await tap('[data-act="d7-adm"][data-v="ver"]'); const vers = await p.evaluate(() => st.d5.versions.map(x => x.v)); console.log('VERSIONS', vers.join(','));
  if (vers.length < 3) fail('knowledge changes are versioned');
  const vOld = await p.evaluate(() => (st.d5.versions.find(x => x.data.rules.filter(r => r.status === 'active').length === 0) || {}).v);
  await tap(`[data-act="d7-restore"][data-v="${vOld}"]`); const after = await p.evaluate(() => st.d5.rules.filter(r => r.status === 'active').length); console.log('RESTORE', vOld, '→ active rules', after);
  if (after !== 0) fail('restoring an earlier version brings back its rules');
  const vNew = await p.evaluate(() => st.d5.versions.find(y => y.data.rules.some(r => r.status === 'active')).v); await tap(`[data-act="d7-restore"][data-v="${vNew}"]`);
  if ((await p.evaluate(() => st.d5.rules.filter(r => r.status === 'active').length)) !== 1) fail('restore the approved rule again');
  await tap('[data-act="d7-ver"][data-v="audit"]'); await p.fill('#d7Aq', 'Nina'); await p.waitForTimeout(200); const au = await txt('.d7atbl'); console.log('AUDIT', au.slice(0, 160));
  if (!/Added Nina Patel/.test(au) || !/Deleted Nina Patel/.test(au)) fail('user changes in the audit log');

  /* 8. Bring your own LLM: settings saved, key in memory only */
  await tap('[data-act="d7-adm"][data-v="llm"]'); await p.selectOption('[data-d7="llm"][data-v="provider"]', 'openai'); await p.fill('[data-d7="llm"][data-v="model"]', 'gpt-4o'); await p.dispatchEvent('[data-d7="llm"][data-v="model"]', 'change');
  await p.fill('#d7LlmKey', 'sk-test-SECRET-123'); await tap('[data-act="d7-llm-save"]');
  const llm = await p.evaluate(() => ({ s: st.d5.llm, ls: JSON.stringify(localStorage) })); if (llm.s.model !== 'gpt-4o' || llm.s.provider !== 'openai' || /SECRET-123/.test(llm.ls)) fail('LLM settings saved; key kept in memory only');
  await S('4_llm');
  await tap('[data-act="d7-adm"][data-v="rsat"]'); await tap('.d7body [data-act="nav-migrate"]'); await p.waitForTimeout(300);
  const tools = await p.$$eval('.mgtool .mgtt b', a => a.map(x => x.textContent)); console.log('MIGRATE', tools.join(', ')); if (tools.join('|') !== 'RSAT|Manual test cases') fail('RSAT migration from the admin panel');

  /* 9. Admin sees only the console */
  await signOut(); await signIn('admin@contoso.com', false);
  if ((await p.evaluate(() => st.view)) !== 'admin' || await p.$('#stages .stage') || await p.$('.d7admbtn')) fail('admins see only the admin console');
  await p.evaluate(() => { st.view = 'plan'; render() }); if ((await p.evaluate(() => st.view)) !== 'admin') fail('admins cannot open the stages');

  /* 10. Expert: the original Plan, Author, Execute, Insights; no Knowledge Hub or Migrate */
  await signOut(); await signIn('sanjeev@contoso.com', false);
  const stages = await p.$$eval('#stages .stage .lbl', a => a.map(x => x.textContent)); if (stages.join('|') !== 'Plan|Author|Execute|Insights') fail('experts see the four stages');
  if (await p.$('.d7adm') || await p.isVisible('#hubBtn') || await p.isVisible('#migBtn')) fail('no admin panel, Knowledge Hub or Migrate for experts');
  if (!(await p.$('.howit')) && !(await p.$('.howflow'))) fail('original start page');
  if ((await p.evaluate(() => st.draft.owner)) !== 'Sanjeev Bhat') fail('owner is the signed-in expert');
  await p.locator('input.field').first().fill('Order to cash 2026.12'); await p.click('[data-act="apps-open"]'); await p.check('[data-act="app-ck"][data-v="d365fo"]'); await p.check('[data-act="app-ck"][data-v="d365ce"]'); await p.click('[data-act="apps-done"]').catch(() => { });
  await p.click('[data-act="create-ws"]'); await p.waitForTimeout(600);
  const ws = await p.evaluate(() => ({ view: st.view, apps: W() && (W().apps || W().app) })); console.log('WORKSPACE', JSON.stringify(ws)); if (ws.view !== 'plan') fail('workspace created with several applications');
  await S('5_plan');

  /* Knowledge Hub reaches Build understanding */
  const kh2 = await p.evaluate(() => W().sources.filter(x => x.type === 'Knowledge Hub' && /^KH-/.test(x.id)).map(x => x.name + ':' + x.status)); console.log('HUB SOURCES', kh2.join(' | '));
  if (kh2.join('|') !== 'Knowledge Hub · Standard Dynamics 365 processes:unread|Knowledge Hub · Business rules:unread|Knowledge Hub · Live D365 configuration:unread') fail('Knowledge Hub sources in the workspace');
  if (!(await p.evaluate(() => W().sources.some(x => x.name === '_spec')))) fail('uploaded specification in the workspace');
  const khText = await p.evaluate(() => W().sources.filter(x => /^KH-/.test(x.id)).map(x => x.text).join(' '));
  if (!/Purchase orders above 50,000 USD/i.test(khText) && !/50,000/.test(khText)) fail('active business rule passed to the workspace');
  if (!/Credit limit is called Credit ceiling/.test(khText) || !/Purchase orders from 25,000 USD need approval/.test(khText)) fail('live configuration passed to the workspace');
  await tap('[data-act="build"]'); await p.waitForTimeout(1500);
  const read = await p.evaluate(() => W().sources.filter(x => /^KH-/.test(x.id)).map(x => x.status)); console.log('AFTER BUILD', read.join(',')); if (read.some(x => x !== 'read')) fail('Build understanding reads the Knowledge Hub');
  /* accelerators in Author's reusable library */
  await tap('[data-act="nav-stage"][data-v="Author"]'); await p.waitForTimeout(300);
  const acc = await p.evaluate(() => { const A = W().author; const L = A.libs.filter(l => l.d5acc); return { n: L.length, open: A.libOpen, tables: A.tables.filter(t => t.d5acc).length, names: L.slice(0, 2).map(l => l.name), adapted: (A.libs.find(l => l.d5acc === 'O2C-03') || { groups: [] }).groups.flatMap(g => g.steps).some(x => /Sales channel/.test(JSON.stringify(x)) || x.col === 'Sales channel') } });
  console.log('ACCELERATORS', JSON.stringify(acc)); if (acc.n !== 22 || acc.tables !== 22 || acc.open || !acc.adapted) fail('22 accelerators adapted to the system, in the reusable library with their data');
  await tap('[data-act="lib-toggle"]'); if (!/D365 · O2C-01/.test(await txt('.libsec'))) fail('accelerators listed in the reusable library (collapsed by default)');
  await S('7_library');
  /* 11. Author: ask for test data on any table with D365 columns */
  await p.evaluate(() => { const w = W(); initAuthor(w); const t = newTable(w, 'Sales order data', ['Customer account', 'Customer group', 'Currency', 'Item number', 'Warehouse', 'Expected result'], 'Designed'); t.rows = [{ id: 'r1', kind: 'positive', v: { 'Customer account': 'US-001', 'Customer group': '10', 'Currency': 'USD', 'Item number': '1000', 'Warehouse': '11', 'Expected result': 'Order saved' } }]; w.author.tab = 'data'; w.author.tblSel = t.id; st.view = 'author'; save(); render() });
  const rows = () => p.evaluate(() => { const t = tbl(W(), W().author.tblSel); return t.rows.map(r => [r.kind, r.v['Customer account'], r.v['Customer group'], r.v['Currency'], r.v['Item number'], r.v['Warehouse'], r.v['Expected result']].join('/')) });
  const ask = async q => { await p.fill('#tPrompt', q); await tap('[data-act="t-prompt"]'); await p.waitForFunction(() => !D5S().ui.tbusy); await p.waitForTimeout(200); return (await p.$('.d7tmsg')) ? txt('.d7tmsg') : '' };
  if (!/Valid data from Dynamics 365/.test(await txt('.tmain'))) fail('D365 columns recognised');
  let r = await ask('Add 3 more customers'); let R = await rows(); console.log('DATA', r, '|', R.join(' '));
  if (!/3 customers added from Dynamics 365/.test(r) || R.slice(1).map(x => x.split('/').slice(0, 4).join('/')).join(' ') !== 'positive/US-002/10/USD positive/US-003/20/USD positive/US-004/20/USD') fail('three valid customers, each with its own group and currency');
  if (/Harbor Retail/.test(await txt('main'))) fail('no record details on screen');
  r = await ask('Add a customer on credit hold'); R = await rows(); if (!/^negative\/US-099\/10\/USD\/.*Blocked/.test(R[R.length - 1])) fail('negative row from a customer on hold');
  r = await ask('Add 2 products with stock'); R = await rows(); console.log('ITEMS', R.slice(-2).join(' '));
  if (!/2 products added/.test(r) || !R.some(x => /\/1001\/11\//.test(x)) || !R.some(x => /\/1003\/13\//.test(x))) fail('products with stock, with their warehouse');
  await p.evaluate(() => { tbl(W(), W().author.tblSel).rows[0].v['Customer account'] = 'US-007'; save() });
  r = await ask('Check this data'); console.log('CHECK', r); if (!/1 value can’t be used in Dynamics 365: US-007 \(On hold/.test(r)) fail('blocked customer found by the check');
  await tap('[data-act="d7-tfix"]'); R = await rows(); if (/US-007/.test(R[0]) || !/1 value replaced with valid records/.test(await txt('.d7tmsg'))) fail('invalid value replaced');
  const n0 = (await rows()).length; await ask('Add 2 negative rows'); if ((await rows()).length !== n0 + 2) fail('other requests keep the built-in data prompt');
  if (/Harbor Retail/.test(await p.evaluate(() => JSON.stringify(localStorage)))) fail('records read from D365 stay in memory');
  await S('6_author');
  /* Execute: full-height list panel with end-to-end flows; quieter middle */
  await p.evaluate(() => { const w = W(); const A = w.author; ['Create customer', 'Create sales order'].forEach((n, i) => A.cases.push({ id: 'CE' + i, folder: null, name: n, groups: [], updated: now() })); const X = initExec(w);
    X.folders.push({ id: 'FE', name: 'Regression', open: true }); [['XA', 'Customers', 'CE0'], ['XB', 'Sales orders', 'CE1']].forEach(([id, n, c]) => X.lists.push({ id, name: n, folder: 'FE', cases: [{ id: c, input: 'default', onFailure: 'inherit' }], profile: 'Regression', onFailure: 'continue', config: xDefaults(), schedule: { mode: 'off', at: '09:00' }, preflight: { heal: false, impact: true } })); X.sel = 'XA'; save() });
  await tap('[data-act="nav-stage"][data-v="Execute"]');
  if (await p.isVisible('.xhero .xovs') || await p.isVisible('.xhero .xflow')) fail('summary tiles and the three-step strip are removed');
  await tap('[data-act="d7-e2e-new"]'); await p.fill('#d7E2EName', 'Order to cash end to end'); await tap('[data-act="d7-e2e-create"]');
  const e2e = await p.evaluate(() => { const L = W().exec.lists.find(l => l.e2e); return L && { name: L.name, lists: L.e2e.length, cases: L.cases.map(c => c.id).join(), halt: L.onFailure, sel: W().exec.sel === L.id } }); console.log('E2E', JSON.stringify(e2e));
  if (!e2e || e2e.lists !== 2 || e2e.cases !== 'CE0,CE1' || e2e.halt !== 'halt' || !e2e.sel || !/Order to cash end to end/.test(await txt('.d7e2e')) || /Order to cash end to end/.test(await txt('.xtree'))) fail('end-to-end flow built from two lists, shown in its own section');
  await S('8_execute');
  await tap('[data-act="nav-stage"][data-v="Insights"]'); await p.waitForTimeout(300);
  await p.click('[data-act="nav-work"]').catch(() => { }); await p.waitForTimeout(200);

  /* 12. the full edition keeps its own roles and areas */
  await p.evaluate(() => avoEdition('all')); await p.waitForTimeout(300);
  if (!(await p.isVisible('#hubBtn')) || !(await p.isVisible('#migBtn')) || await p.isVisible('#engBtn')) fail('full edition restores its top bar');
  if ((await p.evaluate(() => me().roles.join())) !== 'admin') fail('full edition restores roles (Sanjeev is an administrator there)');
  await p.evaluate(() => avoEdition('d365'));

  console.log('ERRORS', JSON.stringify(errs)); if (errs.length) fail('page errors');
  await b.close(); if (!process.exitCode) console.log('D365 ENGINE OK');
})();
