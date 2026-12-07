const {chromium}=require('playwright');
const OUT='/home/claude/handover/screenshots/';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:2,acceptDownloads:true});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.route(/jszip/,r=>r.fulfill({path:'/home/claude/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/pdf(\.worker)?\.min\.js/,r=>r.fulfill({path:'/home/claude/avo/static/'+(r.request().url().includes('worker')?'pdf.worker.min.js':'pdf.min.js'),contentType:'text/javascript'}));await require('./fontroute.js')(p);
await p.goto('http://localhost:8080/avo-test.html');await p.waitForTimeout(600);
await p.evaluate(()=>{st.settings=st.settings||{};st.settings.bridgePort=47199;save()});
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','avoassure');await p.click('[data-act="login"]');await p.waitForTimeout(1200);
await p.evaluate(async()=>{bridgeOK=null;await checkBridge();render()});
const shot=async(n,full,keep)=>{await p.addStyleTag({content:'#toast{transition:none!important}'});if(full)await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(350);await p.evaluate(k=>{const t=document.getElementById('toast');if(t&&!k)t.classList.remove('show')},!!keep);await p.screenshot({path:OUT+n+'.png',fullPage:!!full});console.log('shot',n)};
const txt=async(sel)=>(await p.evaluate(s=>{const e=document.querySelector(s);return e?e.innerText:''},sel)).replace(/\n+/g,' | ');
await p.locator('input.field').first().fill('Order to cash – D365 F&O');await p.click('[data-act="apps-open"]');await p.check('[data-act="app-ck"][data-v="d365fo"]');await p.click('[data-act="apps-done"]').catch(()=>{});
await p.click('[data-act="create-ws"]');await p.waitForTimeout(800);
// empty states before any approval
await p.evaluate(()=>{U().step=3;render()});await shot('assess-risk_empty-specs-not-approved');
await p.evaluate(()=>{U().step=5;render()});await shot('publish_empty-no-approved-tests');
await p.evaluate(()=>{U().step=1;render()});
await p.locator('text=Manual tests, BRD, SRS, PDF, Excel').click();await p.locator('input[type=file]').first().setInputFiles(['/home/claude/t/d365/E_eg.docx','/home/claude/t/d365/B_tcid.docx']);await p.waitForTimeout(2500);
await p.click('[data-act="build"]').catch(e=>console.log('nobuild'));await p.waitForTimeout(9000);
for(let k=0;k<20;k++){if(await p.$('[data-act="gen-specs"]'))break;await p.waitForTimeout(1000)}
console.log('ACTS',await p.$$eval('main [data-act]',a=>[...new Set(a.filter(x=>x.offsetParent).map(x=>x.dataset.act))].join(' ')));
for(const a of ['gen-specs','specs-yes']){const e=await p.$(`[data-act="${a}"]`);if(e&&await e.isVisible()){await e.click();await p.waitForTimeout(1500)}}
console.log('ACTS2',await p.$$eval('main [data-act]',a=>[...new Set(a.filter(x=>x.offsetParent).map(x=>x.dataset.act))].join(' ')));
await p.click('main [data-act="compare"]').catch(e=>console.log('cmp fail'));await p.waitForTimeout(800);
for(let k=0;k<20;k++){const c=await p.$('#modal [data-act="ack"]:not(:checked)');if(!c)break;await c.click().catch(()=>{});await p.waitForTimeout(200)}
await p.click('#modal [data-act="approve-specs"]').catch(e=>console.log('approve fail'));await p.waitForTimeout(1200);
await p.locator('[data-act="step"]',{hasText:'Assess risk'}).first().click();await p.waitForTimeout(1200);
console.log('RISK TEXT',(await txt('main')).slice(0,2500));
await shot('assess-risk_normal');await shot('assess-risk_normal-full',true);
await p.click('[data-act="risk-open"] >> nth=0');await p.waitForTimeout(400);await shot('assess-risk_risk-expanded');
console.log('EXP',(await txt('.rli.open')).slice(0,1200));
const rid=await p.evaluate(()=>U().riskOpen);
await p.fill(`#mit-${rid}`,'Finance controller reviews credit-limit overrides weekly');await p.click(`[data-act="mit-add"][data-r="${rid}"]`);await p.waitForTimeout(400);
await p.locator('.rli.open .mit').last().locator('[data-act="mit-test"]').click();await p.waitForTimeout(400);await shot('assess-risk_after-mitigation-added',false,true);
const cell=await p.$('.hc:not(.zero)');if(cell){await cell.click();await p.waitForTimeout(400);await shot('assess-risk_heatmap-cell-filter')}
await p.click('.rfilter [data-act="heat"]').catch(()=>{});
await p.selectOption('#rmode','release').catch(e=>console.log('rmode',e.message));await p.waitForTimeout(500);await shot('assess-risk_this-release-mode');console.log('PROFILES',await p.$$eval('#profile option',o=>o.map(x=>x.textContent)));
await p.selectOption('#rmode','full');await p.waitForTimeout(300);
// error: generate with no inputs (temporarily emptied, restored after)
await p.evaluate(()=>{const w=W();window.__d=JSON.stringify(w.dyn);w.dyn={manual:[],stories:[],rules:[],screens:[]};});await p.click('[data-act="gen"]');await p.waitForTimeout(300);await shot('assess-risk_error-no-inputs',false,true);
await p.evaluate(()=>{W().dyn=JSON.parse(window.__d);save()});await p.waitForTimeout(3500);
await p.click('[data-act="gen"]');await p.waitForTimeout(800);await shot('assess-risk_after-generate-tests',false,true);
console.log('TESTS',(await txt('main')).slice(0,600));
await p.click('[data-act="sel-all"]');await p.waitForTimeout(200);await p.click('[data-act="approve-sel"]');await p.waitForTimeout(800);
await p.locator('[data-act="step"]',{hasText:'Publish'}).first().click();await p.waitForTimeout(1500);
console.log('PUB',(await txt('main')).slice(0,2500));
await shot('publish_normal');await shot('publish_normal-full',true);
await p.click('[data-act="ptool"][data-v="ado"]').catch(e=>console.log('ptool',e.message));await p.waitForTimeout(500);await shot('publish_tool-selected-connect-form',true);
console.log('FORM',(await txt('main')).slice(-900));
// connecting + error
const ins=await p.$$('.wform input');console.log('inputs',ins.length);
const vals=['https://dev.azure.com/contoso','Order to cash','','xxxxxxxx'];for(let i=0;i<ins.length;i++)await ins[i].fill(vals[i]??'');
await p.click('[data-act="wi-connect"]');await p.waitForTimeout(150);await shot('publish_connecting-loading');
await p.waitForTimeout(8000);await shot('publish_connect-error',true);
// publish modal states (rendered from the app's own modal with sample results; tool not reachable here)
await p.evaluate(()=>{st.modal={type:'pubreal',tool:'ado',phase:'run',n:6};renderModal()});await shot('publish_dialog-publishing-loading');
await p.evaluate(()=>{st.modal={type:'pubreal',tool:'ado',phase:'error',err:'Azure DevOps rejected the request: TF400813 – the user is not authorized to access this resource.'};renderModal()});await shot('publish_dialog-error');
await p.evaluate(()=>{st.modal={type:'pubreal',tool:'ado',phase:'done',created:[['UT-01',1201],['UT-02',1202],['UT-03',1203],['UT-04',1204]].map(([id,k])=>({id,key:'Test case '+k,url:'https://dev.azure.com/contoso/Order%20to%20cash/_workitems/edit/'+k}))};renderModal()});await shot('publish_dialog-done');
await p.evaluate(()=>{st.modal=null;renderModal()});
const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('[data-act="manual"]')]);await p.waitForTimeout(600);await shot('publish_after-generate-document',false,true);console.log('DL',dl&&dl.suggestedFilename());
await p.click('[data-act="auto-send"]');await p.waitForTimeout(500);await shot('publish_after-send-to-author',false,true);await shot('publish_after-send-to-author-full',true);
await p.evaluate(()=>{localStorage.setItem('__ho',JSON.stringify(st))});
const state=await p.evaluate(()=>JSON.stringify(st));require('fs').writeFileSync('/home/claude/t/ho_state.json',state);
console.log('ERRS',errs);await b.close()})();
