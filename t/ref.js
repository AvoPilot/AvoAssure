const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CERR',m.text())});
await p.route(/jszip/,r=>r.fulfill({path:'/home/claude/avo/static/jszip.min.js',contentType:'text/javascript'}));await p.route(/fonts\.g/,r=>r.abort());
await p.goto('file:///home/claude/ref/x/AvoAssure/index.html');await p.waitForTimeout(800);
const f=process.argv[2];
const res=await p.evaluate(async([b64,name])=>{try{const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const cs=await parseManualFile(new File([bin],name));const conv=convertManual(cs);const strip=h=>h.replace(/<[^>]+>/g,'');
  return conv.map(c=>c.title+'\n'+c.steps.map(s=>`   ${s.n}. ${s.action} -> `+s.ir.map(x=>(typeof irText==='function'?strip(irText(x)):JSON.stringify(x))).join(' | ')).join('\n')).join('\n')}catch(e){return 'ERR '+e.message+e.stack}},[fs.readFileSync(f).toString('base64'),f.split('/').pop()]);
console.log(res);await b.close()})();
