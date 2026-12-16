/* Check: the Dynamics 365 engine in the Knowledge Hub (D365 edition).
   Edition shows D365 only; engine knowledge with sources; business rules read by fixed patterns,
   approved by an owner, with boundary checks, conflicts and configuration gaps; Fit Check refuses
   production, discovers, runs and classifies, and gives the same fingerprint on a second run;
   release impact labels every item and the verdict follows the rules. */
const ROOT = require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
(async () => {
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const shot = process.argv.includes('--shots');
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/jszip/, r => r.fulfill({ path: ROOT + '/avo/static/jszip.min.js', contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort());
  await p.goto('file://' + ROOT + '/b/pailot.html'); await p.waitForTimeout(500);
  await p.click('[data-act="demo-user"] >> nth=0'); await p.fill('input[type=password]', 'pailot'); await p.click('[data-act="login"]'); await p.waitForTimeout(800);
  await p.evaluate(() => { st.d5fast = true });
  const txt = async sel => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ');
  const tap = async sel => { await p.waitForSelector(sel); await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await p.click(sel); await p.waitForTimeout(150); };
  const S = async n => { if (shot) await p.screenshot({ path: ROOT + '/t/d5_' + n + '.png', fullPage: true }); };

  /* 1. D365 edition: only D365 in the application picker */
  await p.click('[data-act="apps-open"]'); await p.waitForTimeout(200);
  const apps = await p.$$eval('[data-act="app-ck"]', a => a.map(x => x.dataset.v)); console.log('APPS', apps.join(','));
  if (apps.join(',') !== 'd365fo,d365ce') fail('D365 edition shows only D365 applications');
  await p.click('[data-act="apps-done"]').catch(() => { });

  /* 2. Plan start page is calm: one form and the D365 status, no repeated how-it-works */
  if (await p.$('.howflow') || await p.$('.howit') || !(await p.$('.d6side'))) fail('start page shows the D365 status card only');
  if (/SyteLine/.test(await p.locator('main').innerText())) fail('no SyteLine on the D365 start page');
  /* Knowledge Hub (what Avo knows) and the D365 engine (what it does) are separate areas */
  await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(300);
  const htabs = await p.$$eval('.htabs .ht', a => a.map(x => x.innerText.trim())); console.log('HUB TABS', htabs.join(' | '));
  if (htabs.join('|') !== 'Dynamics 365 processes|Your organization|Projects') fail('Knowledge Hub tabs');
  if (!/5 processes · 20 steps · 22 ready-made tests/.test(await txt('.d5wrap')) || (await p.$$eval('.d5pcard', a => a.length)) !== 5) fail('standard processes in the Knowledge Hub');
  await p.click('#engBtn'); await p.waitForTimeout(300);
  const tabs = await p.$$eval('.htabs .ht', a => a.map(x => x.innerText.trim())); console.log('ENGINE TABS', tabs.join(' | '));
  if (tabs.map(t => t.replace(/\s*\d+$/, '')).join('|') !== 'Overview|Your system|Fit Check|Release impact|Test data') fail('engine tabs');
  if (!/^Release impact\s*\d+$/.test(tabs[3])) fail('release impact shows a number beside its title');
  if (!(await p.$('#engBtn.on')) || await p.$('#hubBtn.on')) fail('top bar marks the engine, not the Knowledge Hub');
  if (!/No system connected/.test(await txt('.d6conn'))) fail('connection bar before connecting');
  const outs = await p.$$eval('.d5out', a => a.map(x => x.innerText.replace(/\s+/g, ' '))); console.log('OUTCOMES', outs.join(' / '));
  if (!/Your system Not connected yet/.test(outs[0]) || !/0\/20 Steps proven/.test(outs[1]) || !/0% proven/.test(await txt('.d5ring'))) fail('executive overview counts');
  if (await p.$('.d5nc')) fail('overview has no “What to do next” section');
  /* a feature the system can't tell about: a person decides in one click */
  await tap('[data-act="hub-tab"][data-v="impact"]');
  if (!(await p.$('[data-act="d6-feat"][data-v="Global inventory accounting"][data-on="0"]'))) fail('unknown feature asks on or off');
  await tap('[data-act="d6-feat"][data-v="Global inventory accounting"][data-on="0"]');
  if (!/ruled out by your configuration/.test(await txt('.d6none summary'))) fail('feature set off rules the change out');
  await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(200);
  const step1 = await txt('.d5step'); console.log('STEP', step1.slice(0, 120)); if (/CustTableListPage/.test(step1) || !/Documented/.test(step1)) fail('business view hides technical details');
  await tap('input[data-d5="tech"]'); if (!/CustTableListPage/.test(await txt('.d5step'))) fail('technical details on request'); await tap('input[data-d5="tech"]');
  await tap('[data-act="d5-proc"][data-v="P2P"]'); if (!/Procure to pay/.test(await txt('.d5proc h2'))) fail('process detail');
  await tap('.d5mod input[value="ce"]'); if ((await p.$$eval('.d5pcard', a => a.length)) !== 3) fail('module scope changes processes'); await tap('.d5mod input[value="ce"]');

  /* 3. Business rules */
  await tap('[data-act="hub-tab"][data-v="org"]'); await tap('[data-act="d5-sub"][data-v="rules"]'); await tap('[data-act="d5-rule-sample"]'); await tap('[data-act="d5-rule-read"]');
  const rules = await p.$$eval('.d5rule', a => a.map(x => x.querySelector('.d5stmt').innerText)); console.log('RULES', rules.length, rules.join(' | '));
  if (rules.length !== 4) fail('four rules read from the sample; the travel sentence is left out');
  if (!/1 sentence didn’t match/.test(await txt('.d5wrap'))) fail('unmatched sentence reported');
  const br1 = '.d5rule[data-rid="BR-001"]';
  const checks = await p.$$eval(br1 + ' .d5chk', a => a.map(x => x.innerText.replace(/\s+/g, ' '))); console.log('CHECKS', checks.join(' | '));
  if (!/50,000 USD → Confirmation allowed/.test(checks[0]) || !/50,000.01 USD → Confirmation blocked until Finance Manager approves/.test(checks[1])) fail('boundary checks');
  if (!/Conflicts with/.test(await txt(br1))) fail('conflict between 50,000 and 75,000 thresholds');
  await tap(br1 + ' [data-act="d5-rule-approve"]'); if (!/Add the rule owner/.test(await p.locator('#toast').innerText())) fail('owner needed before approval');
  await p.fill(br1 + ' .d5own', 'Head of Procurement'); await p.dispatchEvent(br1 + ' .d5own', 'change'); await tap(br1 + ' [data-act="d5-rule-approve"]');
  if (!/Active/.test(await txt(br1))) fail('rule approved and active');
  const br4 = '.d5rule[data-rid="BR-004"]'; await p.fill(br4 + ' .d5own', 'CFO'); await p.dispatchEvent(br4 + ' .d5own', 'change'); await tap(br4 + ' [data-act="d5-rule-approve"]');
  if (!/Conflicts with active BR-001/.test(await p.locator('#toast').innerText())) fail('conflicting rule cannot be approved');
  await S('2_rules');

  /* 4. Fit Check */
  await p.click('#engBtn'); await p.waitForTimeout(200); await tap('[data-act="hub-tab"][data-v="fit"]');
  if (!/Connect your system first/.test(await txt('.d5wrap'))) fail('Fit Check asks to connect first');
  await tap('.d5wrap [data-act="hub-tab"][data-v="system"]'); await p.selectOption('select[data-d5="conn"]', 'production'); await tap('[data-act="d5-fit-connect"]');
  if (!/Production is refused/.test(await txt('.d5wrap'))) fail('production refused');
  await p.selectOption('select[data-d5="conn"]', 'sandbox'); await tap('[data-act="d5-fit-connect"]');
  const sys = await txt('.d5wrap'); if (!/Forms differ from standard/.test(sys) || !/Purchase order approval starts at 25,000 USD/.test(sys) || !/Vendor invoice automation/.test(sys)) fail('live configuration shown');
  if (!/Avo demo sandbox \(simulated\)/.test(await txt('.d6conn'))) fail('connection bar shows the system');
  await tap('[data-act="hub-tab"][data-v="fit"]');
  await S('3_discover');
  await tap('[data-act="d5-fit-run"]'); await p.waitForSelector('.d5fit', { timeout: 10000 });
  const fit = await p.evaluate(() => ({ c: st.d5.fit.counts, fp: st.d5.fit.fp })); console.log('FIT', JSON.stringify(fit));
  const exp = { ok: 14, data: 1, config: 1, custom: 4, blocked: 1, avo: 1 };
  if (JSON.stringify(fit.c) !== JSON.stringify(exp)) fail('fit classification');
  if (!/64%/.test(await txt('.d5big'))) fail('works as-is percentage');
  await S('4_fit');
  await tap('[data-act="d5-fit-again"]'); await tap('[data-act="d5-fit-run"]'); await p.waitForSelector('.d5fit', { timeout: 10000 });
  const fp2 = await p.evaluate(() => st.d5.fit.fp); console.log('FINGERPRINTS', fit.fp, fp2); if (fp2 !== fit.fp) fail('same inputs, same fingerprint');
  if (!(await p.$('.d5locked'))) fail('building test cases is locked until the Fit Check is accepted');
  await tap('[data-act="d5-fit-accept"]'); const layer = await p.evaluate(() => ({ diffs: st.d5.layer.diffs.length, know: st.d5.know })); console.log('LAYER', layer.diffs, JSON.stringify(layer.know).slice(0, 120));
  if (layer.diffs !== 3 || layer.know['O2C.2'] !== 'customised' || layer.know['O2C.5'] !== 'verified') fail('customer layer and statuses');

  /* test cases built from the Fit Check, the customer layer and active rules, imported into Author */
  const sum = await p.$$eval('.d5bsum b', a => a.map(x => x.textContent)); console.log('BUILD', sum.join(','));
  if (sum.join(',') !== '22,11,2,3') fail('build summary: 22 cases, 11 adapted, 2 rule checks, 3 need a fix');
  await tap('[data-act="d5-build-go"]');
  const imp = await p.evaluate(() => { const w = st.workspaces[st.d5.imported.ws]; const A = w.author; const c = k => A.cases.find(x => x.d5Key === k); const T = k => A.tables.find(t => t.id === c(k).table);
    const names = k => c(k).groups.flatMap(g => g.steps.map(s => s.el ? (w.author.screens.flatMap(sc => sc.els).find(e => e.id === s.el) || {}).name : s.a));
    return { n: A.cases.filter(x => x.d5Key).length, lists: w.exec.lists.filter(l => l.d5proc).length, so: names('O2C-03'), wh: T('O2C-06').rows[0].v.Warehouse, po: T('P2P-04').rows.map(r => r.kind + '=' + r.v['Unit price'] + '>' + r.v['Expected result']), wf: c('P2P-04').groups.map(g => g.name), fix: c('R2R-02').groups[1].name } });
  console.log('IMPORTED', JSON.stringify(imp));
  if (imp.n !== 22 || imp.lists !== 5) fail('22 test cases and 5 execution lists');
  if (!imp.so.includes('Sales channel')) fail('customisation: required Sales channel added');
  if (imp.wh !== '11') fail('data: warehouse with stock used');
  if (imp.po.length !== 3 || !/50000.01>Confirmation blocked until Finance Manager approves/.test(imp.po[2])) fail('business rule rows');
  if (!imp.wf.includes('Approval by Category manager')) fail('customised workflow approval added');
  if (imp.fix !== 'Before you run') fail('configuration fix shown before running');
  await tap('[data-act="d5-build-open"]'); await p.waitForTimeout(400); const inA = await p.evaluate(() => st.view); const caseTxt = await p.locator('main').innerText(); if (inA !== 'author' || !/D365 O2C-01/.test(caseTxt)) fail('imported test cases open in Author');
  await S('7_author'); await p.click('#engBtn'); await p.waitForTimeout(200); await tap('[data-act="hub-tab"][data-v="fit"]');
  await tap('[data-act="d5-build-go"]'); const n2 = await p.evaluate(() => st.workspaces[st.d5.imported.ws].author.cases.filter(x => x.d5Key).length); if (n2 !== 22) fail('import again updates, never duplicates');
  /* test data from D365: mapped columns, checked records, plain requests */
  await tap('[data-act="hub-tab"][data-v="data"]');
  const ask = async q => { await p.fill('#d6Ask', q); await tap('[data-act="d6-ask"]'); await p.waitForTimeout(200); return txt('.d6ask'); };
  let r = await ask('Add 3 more customers'); console.log('DATA', r.slice(r.indexOf('rows added') - 2, r.indexOf('rows added') + 160));
  const tdata = () => p.evaluate(() => { const w = st.workspaces[st.d5.imported.ws]; const t = k => w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === k).table); return { o1: t('O2C-01').rows.map(r => [r.v['Customer account'], r.v['Customer group'], r.v['Currency'], r.v['Expected result']].join('/')), o2: w.author.tables.filter(x => x.rows.some(r => r.d6 && r.d6.kind === 'item')).flatMap(x => x.rows.map(r => [r.v['Item number'], r.v['Warehouse']].join('/'))) } });
  let td = await tdata(); console.log('O2C-01', td.o1.join(' | '));
  if (td.o1.slice(1).join(',') !== 'US-002/10/USD/,US-003/20/USD/,US-004/20/USD/' || !/US-007 \(On hold/.test(r) || !/DE-001 \(In legal entity DEMF\)/.test(r) || !/US-008 \(No customer group\)/.test(r)) fail('three valid customers added with their own group and currency; unusable ones left out');
  r = await ask('Add a customer on credit hold'); td = await tdata(); if (!/^US-099\/10\/USD\/Blocked/.test(td.o1[td.o1.length - 1])) fail('negative test data: a customer on credit hold');
  r = await ask('Add 2 products with stock'); td = await tdata(); console.log('O2C-02', td.o2.join(' | '));
  if (!td.o2.includes('1001/11') || !td.o2.includes('1003/13') || td.o2.some(x => /^1002/.test(x))) fail('products with stock, with their warehouse');
  r = await ask('Add 2 sales orders'); if (!/create their own sales orders/.test(r)) fail('sales orders: explained when no test needs one');
  r = await ask('please do something'); if (!/Try “Add 3 more customers”/.test(r)) fail('unclear request explained');
  r = await ask('Check my test data'); if (!/values checked are valid in D365/.test(r)) fail('all test data valid');
  await p.evaluate(() => { const w = st.workspaces[st.d5.imported.ws]; const t = w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === 'O2C-03').table); t.rows[0].v['Customer account'] = 'US-007'; save() });
  r = await ask('Check my test data'); if (!/1 value can’t be used/.test(r) || !/US-007 · On hold/.test(r)) fail('blocked customer found by the check');
  await tap('[data-act="d6-fix"]'); const fixed = await p.evaluate(() => { const w = st.workspaces[st.d5.imported.ws]; return w.author.tables.find(x => x.id === w.author.cases.find(c => c.d5Key === 'O2C-03').table).rows[0].v['Customer account'] });
  console.log('FIXED', fixed); if (fixed === 'US-007' || !/^US-/.test(fixed)) fail('invalid value replaced with a valid record');
  if (/Harbor Retail/.test(await p.evaluate(() => JSON.stringify(localStorage)))) fail('records read from D365 stay in memory');
  await S('8_data');
  /* rule configuration gap now that the system profile is known */
  await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(200); await tap('[data-act="hub-tab"][data-v="org"]'); await tap('[data-act="d5-sub"][data-v="rules"]'); if (!/approval workflow starts at 25,000 USD; this rule says 50,000 USD/.test(await txt(br1))) fail('configuration gap');

  /* 5. Release impact */
  await p.click('#engBtn'); await p.waitForTimeout(200); await tap('[data-act="hub-tab"][data-v="impact"]');
  const lab = async () => p.$$eval('.d5ich', a => a.map(x => x.querySelector('.d5ilab').textContent + ': ' + x.querySelector('b').textContent));
  console.log('IMPACT', (await lab()).join(' | ')); if (!/Ready after review/.test(await txt('.d5verdict h2'))) fail('verdict before run');
  if (!/Vendor invoice automation is on in Avo demo sandbox/.test(await txt('.d5wrap'))) fail('live configuration shown as evidence');
  const l0 = await lab(); if (!l0.some(x => /^Not relevant to you: Global inventory/.test(x)) || !l0.some(x => /^Please review: New workspace/.test(x)) || l0.filter(x => /^To check/.test(x)).length !== 5) fail('impact labels');
  await tap('[data-act="d5-imp-run"]'); const l1 = await lab(); console.log('AFTER RUN', l1.join(' | '));
  if (l1.filter(x => /^Changes confirmed/.test(x)).length !== 3 || !/Not ready/.test(await txt('.d5verdict h2'))) fail('confirmed changes block the release');
  for (const id of ['A1', 'A3', 'A7']) await tap(`[data-act="d5-imp-accept"][data-v="${id}"]`);
  await tap('[data-act="d5-imp-review"][data-v="A5"]');
  const v = await txt('.d5verdict h2'); console.log('VERDICT', v); if (v !== 'Ready') fail('ready after accepting and reviewing');
  await S('5_impact');

  /* 6. Change feed, and Migrate shows D365 sources */
  await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(200); await tap('[data-act="hub-tab"][data-v="records"]'); await tap('[data-act="d5-sub"][data-v="feed"]'); const feed = await p.$$eval('.d5feed', a => a.length); console.log('FEED', feed); if (feed < 6) fail('change feed');
  if (await p.$$eval('.d5feed', a => a.some(x => /^Modules in scope/.test(x.innerText)))) fail('scope changes hidden from the feed by default');
  await tap('[data-act="d5-sub"][data-v="project"]'); await tap('[data-act="hub-tab"][data-v="org"]'); await tap('[data-act="d5-sub"][data-v="know"]'); if (!/Add knowledge/.test(await txt('.d5wrap'))) fail('company knowledge under Organization');
  await S('6_feed');
  await p.click('#migBtn'); await p.waitForTimeout(300); const tools = await p.$$eval('.mgtool .mgtt b', a => a.map(x => x.textContent)); console.log('MIGRATE', tools.join(', '));
  if (tools.join(',') !== 'RSAT,Manual test cases') fail('Migrate shows D365 sources only');

  /* 7. Full edition still available */
  await p.evaluate(() => avoEdition('all')); await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(200);
  if (!(await p.$$eval('.htabs .ht', a => a.map(x => x.innerText.trim()))).includes('Standard')) fail('full edition restores packs');
  if (await p.isVisible('#engBtn')) fail('engine button hidden in the full edition');
  await p.evaluate(() => avoEdition('d365'));
  console.log('ERRORS', JSON.stringify(errs)); if (errs.length) fail('page errors');
  if (!process.exitCode) console.log('D365 ENGINE OK');
  await b.close();
})();
