const B='http://127.0.0.1:47199';const post=(p,b)=>fetch(B+p,{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://localhost:8080'},body:JSON.stringify(b)}).then(r=>r.json());
const steps=[
 ['Navigate',{},'http://127.0.0.1:8765/m3.html'],
 ['Click',{name:'Cloud Identities',type:'button'}],
 ['Enter',{name:'Username',type:'textbox'},'AVO_SBHAGA'],
 ['Enter',{name:'Password',type:'textbox'},'Winter2027?'],
 ['Click',{name:'Sign in',type:'button'},null,true],
 ['Click',{name:'Navigation Menu',type:'button'}],
 ['Click',{name:'See More',type:'button'}],
 ['Verify',{name:'M3',type:'label'},'is shown'],
 ['Click',{name:'M3',type:'button'}],
 ['Press',{name:'',type:'button'},'Control+9'],
 ['Enter',{name:'Search and Start',type:'textbox'},'OIS100'],
 ['Click',{name:'Customer Order – Open',type:'button'}],
 ['Enter',{name:'Customer number',type:'textbox'},'100018'],
 ['Enter',{name:'Address number',type:'textbox'},'08'],
 ['Click',{name:'Next',type:'button'}],
 ['Enter',{name:'Customer order reference',type:'textbox'},'Avo AutoTest1410'],
 ['Click',{name:'Next',type:'button'}],
 ['Enter',{name:'Item number',type:'textbox'},'11000543'],
 ['Enter',{name:'Item quantity',type:'number'},'1'],
 ['Click',{name:'Add',type:'button'}],
 ['Extract',{name:'Customer Order number',type:'label'}],
];
(async()=>{console.log(await post('/start',{reuseSignIn:false}));
 for(const [a,target,value,optional] of steps){const t0=Date.now();const r=await post('/step',{a,target,value:value||'',optional:!!optional,verify:true,timeoutMs:10000,screenshot:false});
  console.log((r.ok?'OK  ':'FAIL')+` ${a} ${target.name||value} ${Date.now()-t0}ms`,r.ok?(r.how||'')+(r.retries?' retries='+r.retries:'')+(r.recovered?' recovered':'')+(r.weak?' weak':'')+(r.value?' value='+r.value:''):r.reason);if(!r.ok&&!optional)break}
 await post('/stop',{saveSignIn:false});})();
