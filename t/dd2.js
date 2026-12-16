const ROOT=require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:1000}});const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.route(/fonts\.g|cdnjs/,r=>r.abort());
await p.goto('http://localhost:8080/pailot.html');await p.waitForTimeout(500);
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','pailot');await p.click('[data-act="login"]');await p.waitForTimeout(700);await p.evaluate(()=>{if(typeof avoEdition==='function')avoEdition('all')});await p.waitForTimeout(200);
await p.locator('input.field').first().fill('dash');await p.click('[data-act="apps-open"]');await p.check('[data-act="app-ck"][data-v="d365fo"]');await p.click('[data-act="apps-done"]').catch(()=>{});await p.click('[data-act="create-ws"]');await p.waitForTimeout(500);
for(const n of [1,2,14]){await p.evaluate(n=>{const w=W();initAuthor(w);initExec(w);w.runs=xSampleRuns().slice(0,n);st.view='insights';const I=initIns(w);I.tab='dashboard';I.dash.sample=false;render()},n);await p.waitForTimeout(300);console.log(n,'runs: widgets',await p.$$eval('.dw',a=>a.length),'errors',errs.length?errs:'none')}
for(const q of ['show pass rate by browser','show failures by cause','show the slowest test cases','show flaky tests','track release confidence over time']){await p.fill('#dprompt',q);await p.click('[data-act="d-add"]');await p.waitForTimeout(200)}
console.log('after prompts widgets',await p.$$eval('.dw',a=>a.length),'errors',errs.length?errs:'none');
await p.screenshot({path:ROOT+'/t/dash.png',fullPage:true});await b.close()})();
