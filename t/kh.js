const {chromium}=require('playwright');
const [app,proc,file]=process.argv.slice(2);
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:1000}});p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.route(/jszip/,r=>r.fulfill({path:'/home/claude/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/fonts\.g/,r=>r.abort());
await p.goto('file:///home/claude/b/pailot.html');await p.waitForTimeout(500);
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','pailot');await p.click('[data-act="login"]');await p.waitForTimeout(800);
await p.locator('input.field').first().fill('KH test '+app);await p.click('[data-act="apps-open"]');await p.check(`[data-act="app-ck"][data-v="${app}"]`);await p.click('[data-act="apps-done"]').catch(()=>{});
if(proc&&proc!=='-'){const f=p.locator('input[placeholder*="standard flow"], input[placeholder*="process"]').first();await f.fill(proc).catch(e=>console.log('noproc'))}
await p.click('[data-act="create-ws"]');await p.waitForTimeout(700);
await p.locator('text=Manual tests, BRD, SRS, PDF, Excel').click();await p.locator('input[type=file]').first().setInputFiles(file);await p.waitForTimeout(2000);
await p.click('[data-act="build"]');await p.waitForTimeout(1500);
const hub=await p.evaluate(()=>{const e=document.querySelector('.hubp');return e?e.innerText:'none'});console.log('HUB PANEL:\n'+hub);
const slots=await p.evaluate(()=>W().slots.filter(s=>s.prov==='standard').map(s=>s.label+': '+s.value.slice(0,70)));console.log('STANDARD FACTS',slots.length);slots.slice(0,14).forEach(x=>console.log('  ',x));
const c=await p.evaluate(()=>confidence(W()).score);console.log('CONFIDENCE',c);console.log('DBG',await p.evaluate(()=>{const w=W();return JSON.stringify({t:wsText(w).slice(0,300),keys:w.packKeys,m:packMatches(w).map(x=>x.P.id+':'+(x.f&&x.f.id)),K:Object.keys(PACKS.m3.flows[0].K||{}),apps:w.apps})}));
await p.screenshot({path:`kh_${app}.png`});
await p.click('[data-act="nav-hub"]');await p.waitForTimeout(800);
console.log('HUB PAGE:',(await p.evaluate(()=>document.querySelector('main').innerText)).slice(0,1500).replace(/\n+/g,' | '));
await p.screenshot({path:`khp_${app}.png`,fullPage:true});
await b.close()})();
