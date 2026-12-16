const ROOT=require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route(/jszip/,r=>r.fulfill({path:ROOT+'/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/fonts\.g/,r=>r.abort());
await p.goto('http://localhost:8080/avo-test.html');await p.waitForTimeout(500);
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','avoassure');await p.click('[data-act="login"]');await p.waitForTimeout(700);await p.evaluate(()=>{if(typeof avoEdition==='function')avoEdition('all')});await p.waitForTimeout(200);
await p.locator('input.field').first().fill('Validation');await p.click('[data-act="apps-open"]');await p.check('[data-act="app-ck"][data-v="d365fo"]');await p.click('[data-act="apps-done"]').catch(()=>{});await p.click('[data-act="create-ws"]');await p.waitForTimeout(600);
await p.locator('text=Manual tests, BRD, SRS, PDF, Excel').click();await p.locator('input[type=file]').first().setInputFiles(ROOT+'/t/d365/E_eg.docx');await p.waitForTimeout(1500);
const shot=async n=>{await p.waitForTimeout(400);await p.screenshot({path:`${ROOT}/t/v_${n}.png`});console.log(n,'errors so far',errs.length)};
await shot('plan_add');await p.click('[data-act="build"]');await p.waitForTimeout(1500);await shot('plan_understand');
await p.evaluate(()=>{const w=W();w.sources.filter(s=>s.cases).forEach(src=>materialize(w,convertManual(src.cases),src.name));st.view='author';render()});await shot('author_cases');
const rb=await p.$('[data-act="rec-into"]')||await p.$('[data-act="rec-open"]');if(rb){await rb.click();await shot('author_record_modal')}else console.log('no rec-open button');
await p.keyboard.press('Escape');await p.evaluate(()=>{st.modal=null;renderModal&&renderModal()});
for(const t of ['repo','data']){await p.click(`[data-act="a-tab"][data-v="${t}"]`);await shot('author_'+t)}
await p.evaluate(()=>{st.view='execute';render()});await shot('execute');
await p.evaluate(()=>{st.view='insights';render()});await shot('insights');
await p.click('[data-act="i-tab"][data-v="dashboard"]');await p.waitForTimeout(400);await p.screenshot({path:ROOT+'/t/v_dashboard.png',fullPage:true});console.log('dashboard widgets',await p.$$eval('.dw',a=>a.length));
await p.click('[data-act="i-tab"][data-v="brand"]');await shot('brand');
await p.evaluate(()=>{st.view='plan';render()});await shot('plan_back');
for(const v of ['hub','audit','users','settings']){await p.evaluate(v=>{st.view=v;render()},v);await shot(v)}
console.log('SIDE hidden on plan?',await p.evaluate(()=>document.body.classList.contains('noside')));
console.log('ERRORS',errs);await b.close()})();
