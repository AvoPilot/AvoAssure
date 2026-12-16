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
  if (nav.join('|') !== 'Knowledge Hub|Overview|User management|Versions and audit|Bring your own LLM|RSAT migration') fail('admin panel sections in order');
  for (const id of ['hubBtn', 'engBtn', 'migBtn']) if (await p.isVisible('#' + id)) fail(id + ' hidden in the D365 edition');

  /* 2. Knowledge Hub: standard knowledge in the background, two inputs */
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

  /* 9. Expert: create a project with modules, then Plan, Author, Execute, Insights */
  await signOut(); await signIn('sanjeev@contoso.com', false);
  if (await p.isVisible('.d7admbtn')) fail('experts have no admin panel');
  if (!(await p.$('.d7create'))) fail('experts start by creating a project');
  await p.fill('#d7PName', 'Release 2026.12 regression'); await p.dispatchEvent('#d7PName', 'input');
  await p.click('[data-d7="mod"][value="scm"] + .d7chk'); await p.waitForTimeout(150); await p.click('[data-d7="mod"][value="fin"] + .d7chk'); await p.waitForTimeout(150);
  if (!/17 tests will be planned/.test(await txt('.d7create'))) fail('two modules: 17 tests');
  await tap('[data-act="d7-create"]');
  const proj = await p.evaluate(() => { const w = st.workspaces[st.ws]; return { name: w.name, mods: w.d7.mods, cases: w.author.cases.length, lists: w.exec.lists.map(l => l.name), view: st.view } }); console.log('PROJECT', JSON.stringify(proj));
  if (proj.view !== 'plan' || proj.cases !== 17 || proj.mods.join() !== 'fin,scm' || proj.lists.join('|') !== 'Order to cash|Procure to pay|Record to report') fail('project created with tests and one execution list per process');
  const plan = await txt('main'); if (!/17 Tests planned/.test(plan) || !/Adds the approval by Category manager/.test(plan)) fail('plan shows the tests and how they were adapted');
  if ((await p.$$eval('#side .topics,#side .hint', a => a.filter(x => x.offsetParent).length))) fail('no extra panels in Plan');
  await tap('[data-act="d7-approve"]'); if ((await p.evaluate(() => st.view)) !== 'author') fail('approving the plan opens Author');
  await S('5_plan');

  /* 10. Author: ask for test data */
  await tap('[data-act="a-tab"][data-v="data"]');
  const tsel = async key => { await p.evaluate(k => { const w = st.workspaces[st.ws]; w.author.tblSel = w.author.cases.find(c => c.d5Key === k).table; D5S().ui.tmsg = null; save(); render() }, key); await p.waitForTimeout(150) };
  const rowsOf = key => p.evaluate(k => { const w = st.workspaces[st.ws]; const t = w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === k).table); return t.rows.map(r => [r.kind, r.v['Customer account'] || r.v['Item number'], r.v['Customer group'] || r.v['Warehouse'] || '', r.v['Currency'] || ''].join('/')) }, key);
  const ask = async q => { await p.fill('#tPrompt', q); await tap('[data-act="t-prompt"]'); await p.waitForFunction(() => !D5S().ui.tbusy); await p.waitForTimeout(200); return (await p.$('.d7tmsg')) ? txt('.d7tmsg') : '' };
  await tsel('O2C-01'); if (!/Valid data from Dynamics 365/.test(await txt('.tmain'))) fail('D365 tables say where the data comes from');
  let r = await ask('Add 3 more customers'); let rows = await rowsOf('O2C-01'); console.log('O2C-01', r, '|', rows.join(' '));
  if (!/3 customers added from Dynamics 365/.test(r) || rows.slice(1).join(' ') !== 'positive/US-002/10/USD positive/US-003/20/USD positive/US-004/20/USD') fail('three valid customers, each with its own group and currency');
  if (await p.$('.d6src') || /Harbor Retail/.test(await txt('main'))) fail('no record details on screen');
  r = await ask('Add a customer on credit hold'); rows = await rowsOf('O2C-01'); if (!/^negative\/US-099/.test(rows[rows.length - 1])) fail('negative row from a customer on hold');
  await tsel('O2C-03'); r = await ask('Add 2 products with stock'); rows = await p.evaluate(() => { const w = st.workspaces[st.ws]; const t = w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === 'O2C-03').table); return t.rows.map(r => r.v['Item number'] + '/' + r.v['Warehouse']) }); console.log('O2C-03', r, '|', rows.join(' '));
  if (!/2 products added/.test(r) || !rows.includes('1001/11') || !rows.includes('1003/13') || rows.some(x => /^1002/.test(x))) fail('products with stock, with their warehouse');
  await p.evaluate(() => { const w = st.workspaces[st.ws]; const t = w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === 'O2C-04').table); t.rows[0].v['Customer account'] = 'US-007'; save() });
  r = await ask('Check this data'); console.log('CHECK', r); if (!/1 value in this project can’t be used/.test(r)) fail('blocked customer found by the check');
  await tap('[data-act="d7-tfix"]'); if (!/1 value replaced with valid records/.test(await txt('.d7tmsg'))) fail('invalid value replaced');
  const before = (await rowsOf('O2C-03')).length; await tsel('O2C-03'); await ask('Add 2 negative rows'); if ((await rowsOf('O2C-03')).length !== before + 2) fail('other requests keep the built-in data prompt');
  if (/Harbor Retail/.test(await p.evaluate(() => JSON.stringify(localStorage)))) fail('records read from D365 stay in memory');
  await S('6_author');

  /* 11. Execute and Insights */
  await tap('[data-act="nav-stage"][data-v="Execute"]'); if (!/Order to cash/.test(await txt('main'))) fail('execution lists by business process');
  await tap('[data-act="nav-stage"][data-v="Insights"]'); await p.waitForTimeout(300);

  /* 12. the full edition keeps its own roles and areas */
  await p.evaluate(() => avoEdition('all')); await p.waitForTimeout(300);
  if (!(await p.isVisible('#hubBtn')) || !(await p.isVisible('#migBtn')) || await p.isVisible('#engBtn')) fail('full edition restores its top bar');
  if ((await p.evaluate(() => me().roles.join())) !== 'admin') fail('full edition restores roles');
  await p.evaluate(() => avoEdition('d365'));

  console.log('ERRORS', JSON.stringify(errs)); if (errs.length) fail('page errors');
  await b.close(); if (!process.exitCode) console.log('D365 ENGINE OK');
})();
