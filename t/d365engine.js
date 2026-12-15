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

  /* 2. Knowledge Hub opens on the D365 engine */
  await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(300);
  const tabs = await p.$$eval('.htabs .ht', a => a.map(x => x.innerText.trim())); console.log('TABS', tabs.join(' | '));
  if (tabs.map(t => t.replace(/\s*\d+$/, '')).join('|') !== 'D365 engine|Organization|Fit Check|Release impact|Projects & records') fail('engine tabs');
  if (!/^Release impact\s*\d+$/.test(tabs[3])) fail('release impact shows a number beside its title');
  const outs = await p.$$eval('.d5out', a => a.map(x => x.innerText.replace(/\s+/g, ' '))); console.log('OUTCOMES', outs.join(' / '));
  if (!/5 Business processes covered 20 steps · 22 ready-made tests/.test(outs[0]) || !/0\/20 Steps proven/.test(outs[1]) || !/0% proven/.test(await txt('.d5ring'))) fail('executive overview counts');
  if (await p.$('.d5nc')) fail('overview has no “What to do next” section');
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
  await tap('[data-act="hub-tab"][data-v="fit"]'); await p.selectOption('select[data-d5="conn"]', 'production'); await tap('[data-act="d5-fit-connect"]');
  if (!/Production is refused/.test(await txt('.d5wrap'))) fail('production refused');
  await p.selectOption('select[data-d5="conn"]', 'sandbox'); await tap('[data-act="d5-fit-connect"]');
  if (!/Forms differ from standard/.test(await txt('.d5wrap'))) fail('discovery');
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
  await S('7_author'); await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(200); await tap('[data-act="hub-tab"][data-v="fit"]');
  await tap('[data-act="d5-build-go"]'); const n2 = await p.evaluate(() => st.workspaces[st.d5.imported.ws].author.cases.filter(x => x.d5Key).length); if (n2 !== 22) fail('import again updates, never duplicates');
  /* rule configuration gap now that the system profile is known */
  await tap('[data-act="hub-tab"][data-v="org"]'); await tap('[data-act="d5-sub"][data-v="rules"]'); if (!/approval workflow starts at 25,000 USD; this rule says 50,000 USD/.test(await txt(br1))) fail('configuration gap');

  /* 5. Release impact */
  await tap('[data-act="hub-tab"][data-v="impact"]');
  const lab = async () => p.$$eval('.d5ich', a => a.map(x => x.querySelector('.d5ilab').innerText + ': ' + x.querySelector('b').innerText));
  console.log('IMPACT', (await lab()).join(' | ')); if (!/Ready after review/.test(await txt('.d5verdict h2'))) fail('verdict before run');
  const l0 = await lab(); if (!l0.some(x => /^Not relevant to you: Global inventory/.test(x)) || !l0.some(x => /^Please review: New workspace/.test(x)) || l0.filter(x => /^To check/.test(x)).length !== 5) fail('impact labels');
  await tap('[data-act="d5-imp-run"]'); const l1 = await lab(); console.log('AFTER RUN', l1.join(' | '));
  if (l1.filter(x => /^Changes confirmed/.test(x)).length !== 3 || !/Not ready/.test(await txt('.d5verdict h2'))) fail('confirmed changes block the release');
  for (const id of ['A1', 'A3', 'A7']) await tap(`[data-act="d5-imp-accept"][data-v="${id}"]`);
  await tap('[data-act="d5-imp-review"][data-v="A5"]');
  const v = await txt('.d5verdict h2'); console.log('VERDICT', v); if (v !== 'Ready') fail('ready after accepting and reviewing');
  await S('5_impact');

  /* 6. Change feed, and Migrate shows D365 sources */
  await tap('[data-act="hub-tab"][data-v="records"]'); await tap('[data-act="d5-sub"][data-v="feed"]'); const feed = await p.$$eval('.d5feed', a => a.length); console.log('FEED', feed); if (feed < 6) fail('change feed');
  if (await p.$$eval('.d5feed', a => a.some(x => /^Modules in scope/.test(x.innerText)))) fail('scope changes hidden from the feed by default');
  await tap('[data-act="d5-sub"][data-v="project"]'); await tap('[data-act="hub-tab"][data-v="org"]'); await tap('[data-act="d5-sub"][data-v="know"]'); if (!/Add knowledge/.test(await txt('.d5wrap'))) fail('company knowledge under Organization');
  await S('6_feed');
  await p.click('#migBtn'); await p.waitForTimeout(300); const tools = await p.$$eval('.mgtool .mgtt b', a => a.map(x => x.textContent)); console.log('MIGRATE', tools.join(', '));
  if (tools.join(',') !== 'RSAT,Manual test cases') fail('Migrate shows D365 sources only');

  /* 7. Full edition still available */
  await p.evaluate(() => avoEdition('all')); await p.click('[data-act="nav-hub"]'); await p.waitForTimeout(200);
  if (!(await p.$$eval('.htabs .ht', a => a.map(x => x.innerText.trim()))).includes('Standard')) fail('full edition restores packs');
  await p.evaluate(() => avoEdition('d365'));
  console.log('ERRORS', JSON.stringify(errs)); if (errs.length) fail('page errors');
  if (!process.exitCode) console.log('D365 ENGINE OK');
  await b.close();
})();
