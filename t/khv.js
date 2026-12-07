const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1440,height:1000}});p.on('pageerror',e=>console.log('PAGEERR',e.message));await p.route(/fonts\.g|cdnjs/,r=>r.abort());
await p.goto('file:///home/claude/b/pailot.html');await p.waitForTimeout(500);
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','pailot');await p.click('[data-act="login"]');await p.waitForTimeout(800);
await p.click('[data-act="nav-hub"]');await p.waitForTimeout(500);await p.click('[data-act="hub-pack"][data-v="d365fo"]');await p.waitForTimeout(500);
await p.evaluate(()=>document.querySelectorAll('details.khd').forEach((d,i)=>{if(i<1)d.open=true}));
await p.screenshot({path:'hub_d365.png',fullPage:true});for(const id of ['saphana','sf','api']){await p.click(`[data-act="hub-pack"][data-v="${id}"]`);await p.waitForTimeout(300)}console.log('ok');await b.close()})();
