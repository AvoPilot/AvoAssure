const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1500,height:950}});const p=await ctx.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.route(/jszip/,r=>r.fulfill({path:'/home/claude/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/fonts\.g/,r=>r.abort());
await p.goto('http://localhost:8080/pailot.html');await p.waitForTimeout(500);
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','pailot');await p.click('[data-act="login"]');await p.waitForTimeout(700);
await p.locator('input.field').first().fill('D365 live');await p.click('[data-act="apps-open"]');await p.check('[data-act="app-ck"][data-v="d365fo"]');await p.click('[data-act="apps-done"]').catch(()=>{});
await p.click('[data-act="create-ws"]');await p.waitForTimeout(600);
await p.locator('text=Manual tests, BRD, SRS, PDF, Excel').click();await p.locator('input[type=file]').first().setInputFiles('/home/claude/t/d365/B_tcid.docx');await p.waitForTimeout(1500);
await p.evaluate(async()=>{const w=W();const f=new File([Uint8Array.from(atob(window.__b64||''),c=>c.charCodeAt(0))],'x');});
/* author import directly from the manual source */
await p.evaluate(()=>{const w=W();const src=w.sources.find(s=>s.cases);materialize(w,convertManual(src.cases),src.name);
  w.envs=[{id:'ENV1',name:'UAT',url:'http://127.0.0.1:8765/d365.html',user:'admin@contoso.com',vars:[]}];envSecrets['ENV1:pw']='pw123';w.envSel='ENV1';st.settings=st.settings||{};st.settings.bridgePort=47199;st.settings.searchSecs=8;st.settings.recWait=15;save();
  const c=w.author.cases[0];const st0=c.groups.flatMap(g=>g.steps).find(s=>s.a==='Click'&&elById(w,s.el).name==='New');elById(w,st0.el).name='Create record';w.author.selected=c.id;st.modal={type:'rx',into:c.id,at:null,tech:'web',mode:'replay',phase:'setup',i:0,ri:0,inc:{}};render()});
await p.waitForTimeout(2500);
const btn=await p.$('[data-act="lv-start"]');if(!btn){console.log('NO lv-start');console.log((await p.evaluate(()=>document.getElementById('modal').innerText)).slice(0,800));process.exit()}
await btn.click();
for(let i=0;i<90;i++){await p.waitForTimeout(2000);const s=await p.evaluate(()=>{const m=st.modal;if(!m||m.type!=='live')return {done:true};return {phase:m.phase,idx:m.idx,n:m.plan.length,reason:m.reason,plan:m.plan.map(x=>(x.status||'-')+':'+(x.lib?'[lib] ':'')+stepWords(W(),x.s)+(x.note?' ('+x.note+')':''))}});
  if(s.done||s.phase==='done'||s.phase==='finished'||(s.idx>=s.n)){console.log(JSON.stringify(s,null,1));break}
  if((s.phase==='human'||s.phase==='paused'||s.reason)&&!globalThis.helped){globalThis.helped=1;console.log('STUCK at',s.idx,s.reason);console.log('PANEL:',(await p.evaluate(()=>{const e=document.querySelector('.stuck');return e?e.innerText:''})).slice(0,300).replace(/\n+/g,' | '));
    await fetch('http://127.0.0.1:47199/test/act',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://localhost:8080'},body:JSON.stringify({selector:'#new'})});await p.waitForTimeout(2500);
    console.log('RECORDED:',(await p.evaluate(()=>{const e=document.querySelector('.recl');return e?e.innerText:''})).replace(/\n+/g,' | '));
    await p.click('[data-act="lv-continue"]');continue}}
console.log('STEPS IN TEST NOW:',await p.evaluate(()=>{const w=W();const c=w.author.cases[0];return c.groups.slice(1,4).map(g=>g.name+': '+g.steps.map(s=>stepWords(w,s)).join(', ')).join(' || ')}));
await p.screenshot({path:'/home/claude/t/live.png'});await b.close()})();
