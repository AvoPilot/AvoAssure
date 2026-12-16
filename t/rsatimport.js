/* Check: an RSAT migration package (made by rsat2avo from samples/o2c) imports through Author › Import JSON,
   re-imports without copies, creates execution lists per suite, and the pilot suite runs green on the D365 test page. */
const ROOT = require('path').resolve(__dirname, '..');
const fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/jszip/, r => r.fulfill({ path: ROOT + '/avo/static/jszip.min.js', contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort());
  await p.goto('http://localhost:8080/avo-test.html'); await p.waitForTimeout(500);
  await p.click('[data-act="demo-user"] >> nth=0'); await p.fill('input[type=password]', 'avoassure'); await p.click('[data-act="login"]'); await p.waitForTimeout(700);await p.evaluate(()=>{if(typeof avoEdition==='function')avoEdition('all')});await p.waitForTimeout(200);
  await p.locator('input.field').first().fill('RSAT migration'); await p.click('[data-act="apps-open"]'); await p.check('[data-act="app-ck"][data-v="d365fo"]'); await p.click('[data-act="apps-done"]').catch(() => { });
  await p.click('[data-act="create-ws"]'); await p.waitForTimeout(600);
  await p.evaluate(() => { const w = W(); w.envs = [{ id: 'ENV1', name: 'UAT', url: 'http://127.0.0.1:8765/d365.html', user: 'admin@contoso.com', vars: [] }]; envSecrets['ENV1:pw'] = 'pw123'; w.envSel = 'ENV1'; st.settings = st.settings || {}; st.settings.bridgePort = 47199; save() });
  await p.evaluate(async () => { bridgeOK = null; await checkBridge() });
  await p.evaluate(() => { st.view = 'author'; render() }); await p.waitForTimeout(500);
  const pkg = ROOT + '/t/fixtures/rsat-o2c.avo-migration.json';
  await p.setInputFiles('#aImport', pkg); await p.waitForSelector('#xmodal .rmtiles', { timeout: 10000 });
  const prev = (await p.locator('#xmodal').innerText()).replace(/\n+/g, ' | '); console.log('PREVIEW', prev.slice(0, 400));
  if (!/Import 4 test cases and 1 data row/.test(prev)) fail('preview counts');
  await p.screenshot({ path: ROOT + '/t/rsat_preview.png' });
  await p.click('[data-act="rm-mode"][data-v="ready"]'); await p.waitForTimeout(200);
  const prev2 = await p.locator('[data-act="rm-go"]').innerText(); console.log('READY-ONLY BUTTON', prev2); if (!/Import 2 test cases and 1 data row/.test(prev2)) fail('ready-only counts');
  await p.click('[data-act="rm-mode"][data-v="all"]'); await p.waitForTimeout(200);
  await p.click('[data-act="rm-go"]'); await p.waitForTimeout(800);
  const snap = () => p.evaluate(() => { const w = W(); const A = w.author; const cs = A.cases.filter(c => c.migKey);
    return { cases: cs.map(c => ({ name: c.name, status: c.mig.status, issues: caseIssues(w, c), steps: c.groups.reduce((n, g) => n + g.steps.length, 0), rows: (tbl(w, c.table) || { rows: [] }).rows.map(r => r.kind),
      review: c.groups.flatMap(g => g.steps).filter(s => s.a === 'Review').length, outs: c.groups.flatMap(g => g.steps).filter(s => s.out).map(s => s.out), uses: c.groups.flatMap(g => g.steps).filter(s => /^\{\{/.test(s.val || '')).map(s => s.val + ' → ' + (stepIssue(w, s) || 'ok')) })),
      lists: (w.exec ? w.exec.lists : []).filter(l => l.rsatSuite).map(l => l.name + ': ' + l.cases.map(i => (A.cases.find(c => c.id === i.id) || {}).name.split(' · ')[0] + (i.input !== 'default' ? '/' + i.input : '')).join(', ')),
      els: allEls(w).filter(e => e.fromRsat).length, withExpr: allEls(w).filter(e => e.fromRsat && e.dna.technical && e.dna.technical.playwright).length, folders: A.folders.filter(f => f.rsat).length } });
  const s1 = await snap(); console.log('IMPORTED', JSON.stringify(s1, null, 1));
  if (s1.cases.length !== 4) fail('4 test cases expected');
  const c2547 = s1.cases.find(c => /RSAT 2547/.test(c.name)); if (!c2547 || c2547.rows.length !== 2 || c2547.issues !== 0) fail('2547: 2 data rows and no issues');
  const c2550 = s1.cases.find(c => /RSAT 2550/.test(c.name)); if (!c2550 || c2550.review < 2 || c2550.issues < 2) fail('2550 must carry Needs review steps');
  const c2548 = s1.cases.find(c => /RSAT 2548/.test(c.name)); if (!c2548 || !c2548.uses.some(u => /\{\{Sales order\}\} → ok/.test(u))) fail('2548 uses the output 2547 saves');
  const c2551 = s1.cases.find(c => /RSAT 2551/.test(c.name)); if (!c2551 || c2551.issues < 1) fail('2551 (old parameter file) must show a Needs review item');
  if (s1.lists.length !== 2) fail('2 execution lists'); if (s1.withExpr < 5) fail('elements keep D365 control locators');
  /* idempotent */
  await p.setInputFiles('#aImport', pkg); await p.waitForSelector('#xmodal .rmtiles'); await p.click('[data-act="rm-go"]'); await p.waitForTimeout(800);
  const s2 = await snap(); if (s2.cases.length !== 4 || s2.lists.length !== 2 || s2.folders !== 1 || s2.els !== s1.els) fail('re-import must update, not copy'); else console.log('RE-IMPORT: no copies');
  await p.evaluate(() => { st.view = 'author'; render() }); await p.waitForTimeout(300); await p.screenshot({ path: ROOT + '/t/rsat_author.png' });
  /* run the pilot suite in Execute */
  await p.evaluate(() => { const w = W(); const X = initExec(w); X.sel = X.lists.find(l => /^Pilot/.test(l.rsatSuite)).id; xList(w).config.browsers = ['chromium']; st.view = 'execute'; render() }); await p.waitForTimeout(600);
  await p.screenshot({ path: ROOT + '/t/rsat_execute.png' });
  await p.click('.xhero [data-act="x-run"]');
  for (let i = 0; i < 120; i++) { await p.waitForTimeout(2000); const s = await p.evaluate(() => { const r = W().runs[0]; return r && r.state }); if (s === 'done') break; }
  const run = await p.evaluate(() => { const r = W().runs[0]; return { jobs: r.jobs.map(j => ({ name: j.name, state: j.state, result: { startedAt: j.result && j.result.startedAt, endedAt: j.result && j.result.endedAt, steps: ((j.result && j.result.steps) || []).map(s => ({ label: s.label, ok: s.ok, skipped: s.skipped, reason: s.reason })) } })) } });
  console.log('RUN', run.jobs.map(j => j.name + ': ' + j.state + (j.state !== 'passed' ? ' – ' + ((j.result.steps.find(s => !s.ok && !s.skipped) || {}).label + ': ' + (j.result.steps.find(s => !s.ok && !s.skipped) || {}).reason) : '')).join(' | '));
  if (run.jobs.length !== 2 || run.jobs.some(j => j.state !== 'passed')) fail('pilot suite must pass on the D365 test page');
  fs.writeFileSync(ROOT + '/t/rsat_avo_results.json', JSON.stringify(run, null, 1));
  if (errs.length) fail('page errors: ' + errs.join('; '));
  console.log(process.exitCode ? 'RSAT IMPORT FAILED' : 'RSAT IMPORT OK'); await b.close();
})();
