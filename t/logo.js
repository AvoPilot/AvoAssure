const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1400,height:800}});await p.route(/fonts\.g|cdnjs/,r=>r.abort());
await p.goto('file:///home/claude/avo/avo-assure.html');await p.waitForTimeout(500);await p.screenshot({path:'lg1.png'});
await p.click('[data-act="demo-user"] >> nth=0');await p.fill('input[type=password]','avoassure');await p.click('[data-act="login"]');await p.waitForTimeout(900);await p.screenshot({path:'lg2.png'});await b.close()})();
