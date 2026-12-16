/* Check: the Migrate workspace (next to Knowledge Hub), end to end, as a business user would use it:
   choose RSAT, bring tests (upload a zip, and connect to an Azure DevOps stand-in), see what was found,
   import, pilot a suite on the D365 test page and compare with RSAT's results. */
const ROOT = require('path').resolve(__dirname, '..');
const fs = require('fs'); const http = require('http'); const path = require('path');
const { chromium } = require('playwright');
const FX = ROOT + '/t/fixtures/rsat-o2c';
function adoStandIn() {
  const srv = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); const send = (b, t) => { res.writeHead(200, { 'Content-Type': t || 'application/json' }); res.end(typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b)); };
    if (req.headers.authorization !== 'Basic ' + Buffer.from(':pat-123').toString('base64')) { res.writeHead(401); return res.end(); }
    const p = u.pathname;
    if (/\/_apis\/testplan\/plans$/.test(p)) return send({ value: [{ id: 77, name: 'O2C regression', state: 'Active' }, { id: 78, name: 'Year-end close' }] });
    if (/\/_apis\/testplan\/plans\/77$/.test(p)) return send({ id: 77, name: 'O2C regression' });
    if (/\/testplan\/Plans\/77\/suites$/.test(p)) return send({ value: [{ id: 1, name: 'Order to cash regression' }, { id: 2, name: 'Pilot - Sales order entry' }] });
    if (/\/Suites\/1\/TestCase$/.test(p)) return send({ value: [2547, 2548, 2550, 2551].map((id, i) => ({ workItem: { id, name: '' }, order: i })) });
    if (/\/Suites\/2\/TestCase$/.test(p)) return send({ value: [2547, 2549].map((id, i) => ({ workItem: { id, name: '' }, order: i })) });
    if (/\/_apis\/wit\/workitems$/.test(p)) { const ids = u.searchParams.get('ids').split(',');
      return send({ value: ids.map(id => ({ id: +id, fields: { 'System.Title': { 2547: 'Create sales order', 2548: 'Find sales order', 2549: 'Create sales order – big order', 2550: 'Confirm purchase order', 2551: 'Release production order' }[id], 'System.Tags': id === '2549' ? 'RSAT:DerivedTestSteps' : '' },
        relations: [...fs.readdirSync(path.join(FX, id, 'attachments')).map(f => ({ rel: 'AttachedFile', url: `http://127.0.0.1:8798/att/${id}/${encodeURIComponent(f)}`, attributes: { name: f } })), ...(id === '2549' ? [{ rel: 'System.LinkTypes.Hierarchy-Reverse', url: 'http://x/_apis/wit/workItems/2547' }] : [])] })) }); }
    const m = /^\/att\/(\d+)\/(.+)$/.exec(p); if (m) return send(fs.readFileSync(path.join(FX, m[1], 'attachments', decodeURIComponent(m[2]))), 'application/octet-stream');
    if (/\/_apis\/test\/runs$/.test(p)) return send({ value: [{ id: 9, state: 'Completed', completedDate: '2026-12-01T10:00:00Z' }] });
    if (/\/_apis\/test\/Runs\/9\/results$/.test(p)) return send({ value: [{ testCase: { id: '2547' }, outcome: 'Passed', durationInMs: 101000 }, { testCase: { id: '2549' }, outcome: 'Passed', durationInMs: 99000 }] });
    res.writeHead(404); res.end(); });
  return new Promise(r => srv.listen(8798, '127.0.0.1', () => r(srv)));
}
(async () => {
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const ado = await adoStandIn();
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/jszip/, r => r.fulfill({ path: ROOT + '/avo/static/jszip.min.js', contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort());
  await p.goto('http://localhost:8080/avo-test.html'); await p.waitForTimeout(500);
  await p.click('[data-act="demo-user"] >> nth=0'); await p.fill('input[type=password]', 'avoassure'); await p.click('[data-act="login"]'); await p.waitForTimeout(700);
  await p.evaluate(() => { if (typeof avoEdition === 'function') avoEdition('all') });
  await p.locator('input.field').first().fill('Order to cash on D365'); await p.click('[data-act="apps-open"]'); await p.check('[data-act="app-ck"][data-v="d365fo"]'); await p.click('[data-act="apps-done"]').catch(() => { });
  await p.click('[data-act="create-ws"]'); await p.waitForTimeout(600);
  await p.evaluate(() => { const w = W(); w.envs = [{ id: 'ENV1', name: 'UAT', url: 'http://127.0.0.1:8765/d365.html', user: 'admin@contoso.com', vars: [] }]; envSecrets['ENV1:pw'] = 'pw123'; w.envSel = 'ENV1'; st.settings = st.settings || {}; st.settings.bridgePort = 47199; save() });
  await p.evaluate(async () => { bridgeOK = null; await checkBridge() });
  const tap = async sel => { await p.waitForSelector(sel); await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await p.click(sel); };
  /* 1. Migrate, next to Knowledge Hub */
  const order = await p.$$eval('header .hubbtn', a => a.filter(x => x.offsetParent).map(x => x.innerText.trim())); console.log('TOP BAR', order.join(' | ')); if (order.join('|') !== 'Knowledge Hub|Migrate') fail('Migrate sits next to Knowledge Hub');
  await p.click('#migBtn'); await p.waitForTimeout(400);
  const tools = await p.$$eval('.mgtool .mgtt b', a => a.map(x => x.textContent)); console.log('TOOLS', tools.join(', ')); if (!tools.includes('RSAT') || tools.length < 12) fail('tool list');
  await p.screenshot({ path: ROOT + '/t/mig_1_tools.png' });
  await tap('[data-act="mg-tool"][data-v="tosca"]'); await p.waitForTimeout(200); await tap('[data-act="mg-want"]'); await p.waitForTimeout(200);
  if (!/noted that you need Tosca/.test(await p.locator('#toast').innerText())) fail('coming-soon request');
  await tap('[data-act="mg-step"][data-v="tool"]'); await tap('[data-act="mg-tool"][data-v="rsat"]'); await p.waitForTimeout(300);
  /* 2a. upload a zip of RSAT's folder */
  await tap('[data-act="mg-src"][data-v="upload"]'); await p.waitForTimeout(200);
  await p.setInputFiles('#mgFiles', ROOT + '/t/fixtures/rsat-o2c.zip'); await p.waitForSelector('.mgfiles', { timeout: 10000 });
  console.log('FILES', (await p.locator('.mgfiles').innerText()).replace(/\s+/g, ' '));
  await p.screenshot({ path: ROOT + '/t/mig_2_bring.png' });
  await tap('[data-act="mg-analyse"]'); await p.waitForSelector('.mghero', { timeout: 20000 });
  const found = (await p.locator('.mghero h2').innerText()); console.log('FOUND', found); if (!/3 of 5 tests can move now\. 2 need a decision first/.test(found)) fail('found headline');
  const fix = await p.locator('.mg2 .panel').first().innerText(); if (!/Picked by position/.test(fix) || !/Select Grid to add a field/.test(fix)) fail('decisions listed in plain words');
  await p.screenshot({ path: ROOT + '/t/mig_3_found.png', fullPage: true });
  const [dl] = await Promise.all([p.waitForEvent('download'), tap('[data-act="mg-dl"][data-v="html"]')]); if (dl.suggestedFilename() !== 'rsat-readiness.html') fail('readiness download');
  /* 2b. Azure DevOps through the live recorder (stand-in) */
  await tap('[data-act="mg-step"][data-v="bring"]'); await tap('[data-act="mg-src"][data-v="ado"]'); await tap('[data-act="mg-clear"]').catch(() => { });
  await p.fill('#mgUrl', 'http://127.0.0.1:8798/contoso'); await p.fill('#mgProj', 'O2C'); await p.fill('#mgTok', 'wrong'); await tap('[data-act="mg-connect"]');
  await p.waitForSelector('.mgerr', { timeout: 20000 }); const e1 = await p.locator('.mgerr').innerText(); console.log('WRONG TOKEN →', e1); if (!/refused access \(401\)/.test(e1)) fail('wrong token message');
  await p.fill('#mgTok', 'pat-123'); await tap('[data-act="mg-connect"]'); await p.waitForSelector('#mgPlan', { timeout: 20000 });
  await p.selectOption('#mgPlan', '77'); await p.waitForSelector('.mgsuites', { timeout: 20000 });
  await p.screenshot({ path: ROOT + '/t/mig_2_ado.png' });
  await tap('[data-act="mg-fetch"]'); await p.waitForSelector('.mgfiles', { timeout: 60000 }); console.log('ADO FILES', (await p.locator('.mgfiles').innerText()).replace(/\s+/g, ' '));
  await tap('[data-act="mg-analyse"]'); await p.waitForSelector('.mghero', { timeout: 20000 });
  const hero = await p.locator('.mghero').innerText(); if (!/O2C regression/i.test(hero)) fail('Azure DevOps source shown');
  const saved = await p.evaluate(() => JSON.stringify(localStorage)); if (saved.includes('pat-123')) fail('token was saved');
  /* 3. choose and import */
  await tap('[data-act="mg-step"][data-v="import"]'); await p.waitForTimeout(300);
  const btn = await p.locator('[data-act="mg-import"]').innerText(); console.log('IMPORT BUTTON', btn); if (!/Import 2 tests/.test(btn)) fail('ready-only import count');
  await tap('[data-act="mg-open-case"]'); await p.waitForTimeout(200);
  await p.screenshot({ path: ROOT + '/t/mig_4_import.png' });
  await tap('[data-act="mg-import"]'); await p.waitForSelector('.mgdone'); console.log('DONE', (await p.locator('.mgdone h2').innerText()));
  const st1 = await p.evaluate(() => { const w = W(); return { cases: w.author.cases.filter(c => c.migKey).map(c => c.name), lists: initExec(w).lists.filter(l => l.rsatSuite).map(l => l.name + ':' + l.cases.length) } });
  console.log('IN THE PROJECT', JSON.stringify(st1)); if (st1.cases.length !== 2 || st1.lists.length !== 2) fail('2 tests and 2 lists imported');
  /* 4. pilot */
  await tap('[data-act="mg-step"][data-v="pilot"]'); await p.waitForTimeout(300);
  const pid = await p.evaluate(() => [...document.querySelectorAll('#mgPList option')].find(o => /^Pilot/.test(o.textContent)).value); await p.selectOption('#mgPList', pid); await p.waitForTimeout(200);
  await tap('[data-act="mg-run"]');
  for (let i = 0; i < 120; i++) { await p.waitForTimeout(2000); const s = await p.evaluate(() => { const w = st.workspaces[MG.imported.wsId]; const r = w.runs.find(x => x.id === MG.pilot.runId); return r && r.state }); if (s === 'done') break; }
  await tap('[data-act="mg-rsat-ado"]'); await p.waitForSelector('.mgcmp', { timeout: 30000 });
  const cmp = (await p.locator('.mgcmp').innerText()).replace(/\n+/g, ' | '); console.log('PILOT', cmp.slice(0, 300)); if (!/behaves the same on both/.test(cmp) || !/2 of 2 same outcome/.test(cmp)) fail('pilot comparison');
  await p.setInputFiles('#mgRsatCsv', ROOT + '/t/fixtures/rsat-o2c-results.csv'); await p.waitForTimeout(500); if (!/from rsat-o2c-results\.csv/.test(await p.locator('.mgpil').innerText())) fail('CSV results');
  await p.screenshot({ path: ROOT + '/t/mig_5_pilot.png', fullPage: true });
  const [dl2] = await Promise.all([p.waitForEvent('download'), tap('[data-act="mg-dl"][data-v="pilot"]')]); if (dl2.suggestedFilename() !== 'rsat-pilot.html') fail('pilot download');
  ado.close();
  if (errs.length) fail('page errors: ' + errs.join('; '));
  console.log(process.exitCode ? 'MIGRATE FAILED' : 'MIGRATE OK'); await b.close();
})();
