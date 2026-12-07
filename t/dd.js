const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.stack.split('\n').slice(0,4).join(' | ')));await p.route(/fonts\.g|cdnjs/,r=>r.abort());
await p.goto('http://localhost:8080/pailot.html');await p.waitForTimeout(500);
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','pailot');await p.click('[data-act="login"]');await p.waitForTimeout(700);
await p.locator('input.field').first().fill('dash');await p.click('[data-act="apps-open"]');await p.check('[data-act="app-ck"][data-v="d365fo"]');await p.click('[data-act="apps-done"]').catch(()=>{});await p.click('[data-act="create-ws"]');await p.waitForTimeout(500);
await p.evaluate(()=>{const w=W();initAuthor(w);initExec(w);w.runs=xSampleRuns().slice(0,1);st.view='insights';initIns(w).tab='dashboard';render()});await p.waitForTimeout(500);
await b.close()})();
