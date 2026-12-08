/* Check 6: Plan > Add knowledge > Work items connects to SAP Cloud ALM, says so, and imports a chosen test plan */
const ROOT = require('path').resolve(__dirname, '..');
const { chromium } = require('playwright');
const { start } = require('./calm_mock.js');
(async () => {
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const mock = await start(8799);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/jszip/, r => r.fulfill({ path: ROOT + '/avo/static/jszip.min.js', contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort());
  await p.goto('http://localhost:8080/avo-test.html'); await p.waitForTimeout(500);
  await p.evaluate(() => { st.settings = st.settings || {}; st.settings.bridgePort = 47199; save() });
  await p.click('[data-act="demo-user"] >> nth=0'); await p.fill('input[type=password]', 'avoassure'); await p.click('[data-act="login"]'); await p.waitForTimeout(700);
  await p.evaluate(async () => { bridgeOK = null; await checkBridge() });
  await p.locator('input.field').first().fill('O2C on S/4HANA'); await p.click('[data-act="apps-open"]'); await p.check('[data-act="app-ck"][data-v="saphana"]').catch(() => p.check('[data-act="app-ck"] >> nth=0')); await p.click('[data-act="apps-done"]').catch(() => { });
  await p.click('[data-act="create-ws"]'); await p.waitForTimeout(600);
  await p.click('[data-act="mode"][data-v="connect"]'); await p.waitForTimeout(300);
  const tile = await p.locator('.toolt', { hasText: 'SAP Cloud ALM' }).count(); if (!tile) fail('no Cloud ALM tile');
  await p.click('[data-act="wtool"][data-v="calm"]'); await p.waitForTimeout(300);
  const labels = await p.$$eval('.wform .fl span', a => a.map(x => x.textContent)); console.log('FIELDS', labels.join(' | '));
  const fill = async (sec) => { await p.fill('#wi_url', 'http://127.0.0.1:8799'); await p.fill('#wi_auth', 'http://127.0.0.1:8799'); await p.fill('#wi_user', 'sb-calm-client!b123'); await p.fill('#wi_token', sec); await p.fill('#wi_project', 'S/4HANA Order to Cash'); };
  // wrong secret: clear error, no success message
  await fill('wrong'); await p.click('[data-act="wi-connect"]'); await p.waitForSelector('.wform .err', { timeout: 20000 });
  const err = await p.locator('.wform .err').innerText(); console.log('WRONG SECRET →', err); if (!/rejected the client ID or client secret/.test(err)) fail('wrong secret error'); if (await p.locator('.calmok').count()) fail('success shown on failure');
  // right secret
  await fill('right-secret'); await p.click('[data-act="wi-connect"]'); await p.waitForSelector('.calmok', { timeout: 20000 });
  const ok = await p.locator('.calmok').innerText(); console.log('CONNECTED →', ok.replace(/\n/g, ' | ')); if (!/Successfully connected to SAP Cloud ALM/.test(ok)) fail('success message');
  const items = await p.$$eval('.wit', a => a.map(x => x.innerText.replace(/\s+/g, ' ').trim())); console.log('ITEMS', items);
  if (items.length !== 1 || !/TP-12/.test(items[0])) fail('only the project\'s test plan should be listed');
  await p.screenshot({ path: ROOT + '/t/calm_connected.png' });
  await p.check('[data-act="wisel"][data-v="TP-12"]'); await p.click('[data-act="wi-import"]');
  await p.waitForFunction(() => W().sources.some(s => s.kind === 'testplan'), null, { timeout: 30000 });
  const src = await p.evaluate(() => { const s = W().sources.find(s => s.kind === 'testplan'); return { name: s.name, type: s.type, statements: s.statements, cases: s.cases.map(c => ({ t: c.title, steps: c.steps.map(x => x.action + ' => ' + x.expected) })) } });
  console.log('IMPORTED', JSON.stringify(src, null, 1));
  if (src.cases.length !== 2 || src.statements !== 6) fail('expected 2 test cases and 6 steps');
  if (!/^Open the Create Sales Orders app/.test(src.cases[0].steps[0])) fail('actions must follow their sequence');
  if (/<p>/.test(JSON.stringify(src))) fail('HTML must be stripped');
  // the understanding is built from it, as before
  await p.click('[data-act="build"]'); await p.waitForTimeout(9000);
  const read = await p.evaluate(() => W().sources.find(s => s.kind === 'testplan').status); console.log('SOURCE STATUS', read); if (read !== 'read') fail('Build understanding did not read the test plan');
  // the secret is never saved
  const saved = await p.evaluate(() => JSON.stringify(localStorage)); if (saved.includes('right-secret')) fail('client secret was saved');
  // Publish keeps Cloud ALM as "not available yet"
  const pub = await p.evaluate(() => pubPanel(W(), Object.assign({}, U(), { ptool: 'calm' }))); if (!/isn’t available yet/.test(pub)) fail('publish note');
  // Test Plans API not enabled for the key: manual test cases are offered instead
  mock.srv.close(); const mock2 = await start(8799, { noPlans: true });
  await p.click('[data-act="step"][data-v="1"]'); await p.waitForTimeout(300); await p.click('[data-act="mode"][data-v="connect"]').catch(() => { }); await p.waitForTimeout(300); await p.click('[data-act="wi-disconnect"]'); await p.waitForTimeout(200); await fill('right-secret'); await p.click('[data-act="wi-connect"]'); await p.waitForSelector('.calmok', { timeout: 20000 });
  const items2 = await p.$$eval('.wit', a => a.map(x => x.innerText.replace(/\s+/g, ' ').trim())); console.log('FALLBACK ITEMS', items2); if (items2.length !== 2) fail('fallback to test cases');
  mock2.srv.close();
  if (errs.length) fail('page errors: ' + errs.join('; '));
  console.log(process.exitCode ? 'CALM FAILED' : 'CALM OK'); await b.close();
})();
