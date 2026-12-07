const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.route(/jszip/,r=>r.fulfill({path:'/home/claude/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/pdf(\.worker)?\.min\.js/,r=>r.fulfill({path:'/home/claude/avo/static/'+(r.request().url().includes('worker')?'pdf.worker.min.js':'pdf.min.js'),contentType:'text/javascript'}));await p.route(/fonts\.g/,r=>r.abort());p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.goto('file:///home/claude/b/pailot.html');await p.waitForTimeout(800);
const res=await p.evaluate(async([docx,txt])=>{const bin=Uint8Array.from(atob(docx),c=>c.charCodeAt(0));const f=new File([bin],'Infor_M3_Manual_Test_Case.docx');
 const cs=await parseManualFile(f);const conv=convertManual(cs);const strip=h=>h.replace(/<[^>]+>/g,'');
 const out=conv.map(c=>({title:c.title,data:c.data,steps:c.steps.map(s=>`${s.n}. ${s.action}\n     -> `+s.ir.map(x=>strip(irText(x))+(x.screen?`  [${x.screen}]`:'')).join('\n     -> '))}));
 const f2=new File([txt],'PPF TCs.txt');const cs2=await parseManualFile(f2);const c2=convertManual(cs2);
 return {out,out2:c2.map(c=>({title:c.title,steps:c.steps.map(s=>`${s.n}. ${s.action} -> `+s.ir.map(x=>strip(irText(x))).join(' | '))}))}},[fs.readFileSync('m3.docx').toString('base64'),fs.readFileSync('ppf.txt','utf8')]);
for(const c of res.out){console.log('TITLE',c.title);console.log('DATA',JSON.stringify(c.data));c.steps.forEach(s=>console.log(s))}
for(const c of res.out2){console.log('TITLE2',c.title);c.steps.forEach(s=>console.log(s))}
await b.close()})();
