const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));
await p.route(/jszip/,r=>r.fulfill({path:'/home/claude/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/fonts\.g/,r=>r.abort());
await p.goto((process.env.APP||'file:///home/claude/b/pailot.html'));await p.waitForTimeout(600);
for(const f of process.argv.slice(2)){const res=await p.evaluate(async([b64,name])=>{const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const cs=await parseManualFile(new File([bin],name));const conv=convertManual(cs);const strip=h=>h.replace(/<[^>]+>/g,'');
  return conv.map(c=>c.title+'\n'+c.steps.map(s=>`   ${s.n}. ${s.action} -> `+s.ir.map(x=>strip(irText(x))).join(' | ')).join('\n')).join('\n')},[fs.readFileSync(f).toString('base64'),f.split('/').pop()]);
 console.log('=====',f);console.log(res)}
await b.close()})();
