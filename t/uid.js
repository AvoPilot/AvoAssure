const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:950}});p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.route(/jszip/,r=>r.fulfill({path:'/home/claude/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/pdf(\.worker)?\.min\.js/,r=>r.fulfill({path:'/home/claude/avo/static/'+(r.request().url().includes('worker')?'pdf.worker.min.js':'pdf.min.js'),contentType:'text/javascript'}));await p.route(/fonts\.g/,r=>r.abort());
await p.goto('file:///home/claude/b/pailot.html');await p.waitForTimeout(600);
await p.click('[data-act="demo-user"] >> nth=0').catch(e=>console.log('du',e.message));await p.waitForTimeout(300);
await p.fill('input[type=password]','pailot');await p.click('[data-act="login"]');await p.waitForTimeout(1500);

const T=async(n)=>{console.log('---',n);console.log((await p.evaluate(()=>document.querySelector('main')?document.querySelector('main').innerText:document.body.innerText)).slice(0,2500))};
await p.locator('input.field').first().fill('M3 customer order');
await p.click('[data-act="apps-open"]');await p.waitForTimeout(300);
const apps=await p.$$eval('[data-act="app-ck"]',a=>a.map(x=>x.innerText.replace(/\s+/g,' ')));console.log('APPS',apps.join(' | '));
await p.check('[data-act="app-ck"][data-v="d365fo"]');await p.waitForTimeout(200);
await p.click('[data-act="apps-done"]').catch(()=>{});await p.waitForTimeout(200);
await p.click('[data-act="create-ws"]');await p.waitForTimeout(1000);
await p.screenshot({path:'s2.png'});
await p.locator('text=Manual tests, BRD, SRS, PDF, Excel').click();await p.waitForTimeout(300);const fi=p.locator('input[type=file]').first();await fi.setInputFiles('/home/claude/t/d365/B_tcid.docx');await p.waitForTimeout(2500);
await p.screenshot({path:'s3.png',fullPage:true});
await p.click('[data-act="build"]').catch(e=>console.log('nobuild'));await p.waitForTimeout(4000);await p.waitForTimeout(6000);await p.screenshot({path:'s4.png',fullPage:true});
console.log('HUB',await p.evaluate(()=>{const w=W();return JSON.stringify({feed:w.hubFeed.length,applied:w.hub.applied.length,packs:w.packIds,std:w.slots.filter(s=>s.prov==='standard').map(s=>s.label)})}));
console.log('HUBTXT',await p.evaluate(()=>{const f=document.querySelector('.feed');return f?f.innerText.replace(/\s+/g,' ').slice(0,600):'none'}));
const steps=await p.$$eval('[data-act="step"]',a=>a.map(x=>x.dataset.v+':'+x.innerText.replace(/\s+/g,' ')));console.log('STEPS',steps);

const acts=async()=>console.log('ACTS',await p.$$eval('main [data-act]',a=>[...new Set(a.filter(x=>x.offsetParent).map(x=>x.dataset.act+(x.innerText?'('+x.innerText.trim().slice(0,25)+')':'')))].join(' ')));
await acts();
for(const a of ['gen-specs','specs-yes']){const e=await p.$(`[data-act="${a}"]`);if(e&&await e.isVisible()){await e.click();await p.waitForTimeout(1200);console.log('clicked',a)}}
console.log('APPROVE BTN',await p.$$eval('[data-act="approve-specs"],[data-act="compare"]',a=>a.map(x=>x.dataset.act+':'+x.disabled+':'+x.innerText.trim())));
await p.click('main [data-act="compare"]').catch(e=>console.log('cmp fail'));await p.waitForTimeout(800);
console.log('MODAL',(await p.evaluate(()=>[...document.querySelectorAll('#modal .acks, #modal .err, #modal .row.end')].map(x=>x.innerText).join(' || '))));
for(let k=0;k<20;k++){const c=await p.$('#modal [data-act="ack"]:not(:checked)');if(!c)break;await c.click().catch(()=>{});await p.waitForTimeout(250)}await p.waitForTimeout(400);
await p.click('#modal [data-act="approve-specs"]').catch(e=>console.log('approve fail',e.message.slice(0,80)));await p.waitForTimeout(1200);
await p.locator('[data-act="step"]',{hasText:'Assess risk'}).first().click();await p.waitForTimeout(1500);await T('risk');await p.screenshot({path:'s5.png',fullPage:true});
const g=await p.$('[data-act="gen"]');if(g){await g.click();await p.waitForTimeout(3000)}
await p.screenshot({path:'s6.png',fullPage:true});
await p.click('[data-act="sel-all"]').catch(e=>console.log('nosel'));await p.waitForTimeout(300);await p.click('[data-act="approve-sel"]').catch(e=>console.log('noapprove'));await p.waitForTimeout(800);
await p.click('[data-act="nav-stage"][data-v="author"]').catch(async()=>{await p.locator('text=Author').first().click()});await p.waitForTimeout(1200);
const imp=await p.$('[data-act="a-import-plan"]');if(imp){await imp.click();await p.waitForTimeout(1500)}else console.log('no import btn');
const cases=await p.evaluate(()=>W().author.cases.map(c=>c.name));console.log('CASES',cases);
const det=await p.evaluate(()=>{const w=W();return w.author.cases.slice(0,3).map(c=>c.name+'\n'+c.groups.map(g=>'  ['+g.name+']\n'+g.steps.map(s=>'     '+stepLine(w,s).replace(/<[^>]+>/g,'').replace(/\s+/g,' ')+(s.optional?' (optional)':'')).join('\n')).join('\n')).join('\n\n')});console.log(det);
console.log('LIBS',await p.evaluate(()=>{const w=W();return w.author.libs.map(l=>l.name+': '+l.groups[0].steps.map(s=>stepLine(w,s).replace(/<[^>]+>/g,'').replace(/\s+/g,' ')+(s.optional?' (opt)':'')).join(' | '))}));
console.log('PUBLISH FW',await p.evaluate(()=>typeof FW));
const tb=await p.evaluate(()=>{const w=W();const c=w.author.cases[0];const t=w.author.tables.find(t=>t.id===c.table);return t?JSON.stringify({cols:t.cols.map(c=>c.name),pos:t.rows.find(r=>r.kind==='positive').v}):'no table'});console.log('TABLE',tb);
await p.screenshot({path:'s7.png'});




await b.close()})();
