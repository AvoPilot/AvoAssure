const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const c=await b.newContext();
const src=fs.readFileSync('/home/claude/avo/static/recorder-bridge.js','utf8');const m=src.match(/const CAPTURE = `([\s\S]*?)`;\n/);const CAP=eval('`'+m[1]+'`');
await c.exposeBinding('__avoCapture',()=>{});await c.addInitScript(CAP);const p=await c.newPage();p.on('console',x=>console.log('console',x.text()));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://127.0.0.1:8765/m3.html');console.log(await p.evaluate(()=>[window.__avoMutN,window.__avoCaptureInstalled]));
await p.click('#ci');await p.waitForTimeout(300);console.log(await p.evaluate(()=>window.__avoMutN));await b.close()})();
