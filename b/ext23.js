/* ====== ext23: Migrate workspace (next to Knowledge Hub): bring tests from other automation tools into Avo Assure ======
   Business-first wording. RSAT is fully supported; other tools are listed honestly. The Azure DevOps token stays in memory. */
const MG_TOOLS=[
 {k:'rsat',name:'RSAT',full:'Regression Suite Automation Tool',by:'Microsoft · Dynamics 365 finance and operations',mono:'RS',c:'#0F6CBD',st:'ready',note:'Microsoft retires RSAT after 15 May 2027'},
 {k:'tosca',name:'Tosca',full:'Tricentis Tosca',by:'Tricentis · SAP, Salesforce, web',mono:'To',c:'#1E5AA8',st:'soon'},
 {k:'uft',name:'UFT One',full:'OpenText UFT One (formerly Micro Focus UFT, QTP)',by:'OpenText · SAP GUI, web, desktop',mono:'UF',c:'#2A6EBB',st:'soon'},
 {k:'certify',name:'Certify',full:'Worksoft Certify',by:'Worksoft · SAP, Oracle, web',mono:'WC',c:'#E2722D',st:'soon'},
 {k:'cbta',name:'SAP CBTA / eCATT',full:'SAP Component-Based Test Automation and eCATT',by:'SAP · Solution Manager',mono:'SA',c:'#1F6AA8',st:'soon'},
 {k:'selenium',name:'Selenium',full:'Selenium WebDriver',by:'Open source · web',mono:'Se',c:'#3C8F3C',st:'soon'},
 {k:'playwright',name:'Playwright',full:'Playwright recordings',by:'Microsoft · open source · web',mono:'Pw',c:'#2D7A5A',st:'author',note:'Already supported: Author › Import Playwright recording'},
 {k:'cypress',name:'Cypress',full:'Cypress',by:'Open source · web',mono:'Cy',c:'#3A3A3A',st:'soon'},
 {k:'katalon',name:'Katalon',full:'Katalon Studio',by:'Katalon · web, mobile, API',mono:'Ka',c:'#3B9B5E',st:'soon'},
 {k:'leapwork',name:'Leapwork',full:'Leapwork',by:'Leapwork · no-code, web, desktop',mono:'Lw',c:'#6A3CC8',st:'soon'},
 {k:'provar',name:'Provar',full:'Provar',by:'Provar · Salesforce',mono:'Pv',c:'#1B8ACB',st:'soon'},
 {k:'testcomplete',name:'TestComplete',full:'SmartBear TestComplete',by:'SmartBear · desktop, web',mono:'TC',c:'#4CA04C',st:'soon'},
 {k:'ranorex',name:'Ranorex',full:'Ranorex Studio',by:'Ranorex · desktop, web',mono:'Rx',c:'#D4442E',st:'soon'},
 {k:'eggplant',name:'Eggplant',full:'Keysight Eggplant',by:'Keysight · image-based',mono:'Eg',c:'#6B3B8F',st:'soon'},
 {k:'robot',name:'Robot Framework',full:'Robot Framework',by:'Open source · keyword-driven',mono:'RF',c:'#2B2B2B',st:'soon'},
 {k:'manual',name:'Manual test cases',full:'Manual test cases in Word or Excel',by:'Any application',mono:'Mn',c:'#7A5B00',st:'plan',note:'Already supported: Plan › Add knowledge › Upload'}];
const MG_STEPS=[['tool','Choose the tool'],['bring','Bring the tests'],['found','What we found'],['import','Choose and import'],['pilot','Pilot']];
let MG={step:'tool',tool:null,source:'ado',conn:{url:'',project:'',token:''},plans:null,plan:null,suites:null,suiteSel:{},files:[],busy:'',err:'',result:null,mode:'ready',lists:true,target:null,imported:null,pilot:{list:null,rsat:null,rsatFrom:'',runId:null},open:{}};
const MGL={ok:'Ready',check:'Check in first run',attention:'Needs a decision'};
const mgPill=l=>`<span class="mgpill ${l}">${MGL[l]||esc(l)}</span>`;
function mgGo(s){MG.step=s;MG.err='';render()}
function mgMono(t,sz){return `<span class="mgmono" style="--mc:${t.c};width:${sz||40}px;height:${sz||40}px">${t.mono}</span>`}
function viewMigrate(){const t=MG_TOOLS.find(x=>x.k===MG.tool);const idx=MG_STEPS.findIndex(s=>s[0]===MG.step);
  const steps=`<nav class="mgsteps">${MG_STEPS.map(([k,l],i)=>{const done=i<idx,on=i===idx,can=i<=idx||(k==='found'&&MG.result)||(k==='import'&&MG.result)||(k==='pilot'&&MG.imported);return `<button class="mgst ${on?'on':''} ${done?'done':''}" ${can?`data-act="mg-step" data-v="${k}"`:'disabled'}><span class="mgn">${done?ico('check',13):i+1}</span>${l}</button>${i<MG_STEPS.length-1?'<i class="mgsep"></i>':''}`}).join('')}</nav>`;
  const head=`<div class="mghead"><div><h1>Migrate tests</h1><p class="faint">Bring your automated tests from another tool into Avo Assure, check what’s ready, and prove it with a pilot before you switch.</p></div>${t?`<div class="mgsrc">${mgMono(t,32)}<div><b>${esc(t.full)}</b><small>${esc(t.by)}</small></div></div>`:''}</div>`;
  const body={tool:mgTool,bring:mgBring,found:mgFound,import:mgImportView,pilot:mgPilot}[MG.step]();
  return `<div class="mgwrap">${head}${steps}${MG.err?`<div class="mgerr">${ico('alert',16)}<span>${esc(MG.err)}</span></div>`:''}${body}</div>`}
/* 1 — tool */
function mgTool(){const g=st=>MG_TOOLS.filter(t=>t.st===st);
  const tile=t=>`<button class="mgtool mgs-${t.st}" data-act="mg-tool" data-v="${t.k}">${mgMono(t)}<span class="mgtt"><b>${esc(t.name)}</b><small>${esc(t.by)}</small></span>${t.st==='ready'?'<span class="mgtag ok">Available</span>':t.st==='soon'?'<span class="mgtag">Coming soon</span>':'<span class="mgtag acc">Already in Avo</span>'}</button>`;
  return `<section class="panel"><h2>Where are your tests today?</h2><p class="faint sm">Pick the tool your automated tests run in now.</p>
   <div class="mgtools">${g('ready').map(tile).join('')}${g('author').map(tile).join('')}${g('plan').map(tile).join('')}</div>
   <h3 class="mgh3">More tools</h3><div class="mgtools">${g('soon').map(tile).join('')}</div>
   <p class="faint xs">Product and company names are used only to identify the tools; Avo Assure isn’t affiliated with their owners.</p></section>`}
/* 2 — bring the tests */
function mgBring(){const t=MG_TOOLS.find(x=>x.k===MG.tool);if(!t)return mgTool();
  if(t.st!=='ready')return `<section class="panel mgsoon">${mgMono(t,56)}<h2>${esc(t.full)}</h2>${t.note?`<p>${esc(t.note)}.</p><button class="btn pri" data-act="mg-there" data-v="${t.k}">${ico('arrow',16)} Take me there</button>`:`<p>Migration from ${esc(t.name)} isn’t available yet. Tell us you need it and we’ll let you know when it’s ready; it helps us decide what comes next.</p><button class="btn pri" data-act="mg-want" data-v="${t.k}">${ico('send',16)} Tell us you need ${esc(t.name)}</button>`}<button class="btn" data-act="mg-step" data-v="tool">Back</button></section>`;
  const C=MG.conn;const src=MG.source;const n=MG.files.length;const recs=MG.files.filter(f=>/\.(xml|axtr)$/i.test(f.path)).length,xl=MG.files.filter(f=>/\.xlsx$/i.test(f.path)).length;
  const ado=`<div class="mgform"><label class="fl"><span>Azure DevOps organization</span><input class="field" id="mgUrl" value="${esc(C.url)}" placeholder="https://dev.azure.com/your-organization"></label>
     <label class="fl"><span>Project</span><input class="field" id="mgProj" value="${esc(C.project)}" placeholder="Project that holds your RSAT test plans"></label>
     <label class="fl"><span>Personal access token</span><input class="field" id="mgTok" type="password" autocomplete="off" value="${C.token?'••••••••':''}" placeholder="Read access to Work Items and Test Management"></label></div>
    <p class="faint xs">${ico('shield',12)} The token is used for this session only and never saved. Connections run through the live recorder on this computer.</p>
    ${MG.plans?`<div class="mgplan"><label class="fl"><span>Test plan</span><select class="field" id="mgPlan"><option value="">Choose the test plan…</option>${MG.plans.map(p=>`<option value="${p.id}" ${String(MG.plan)===String(p.id)?'selected':''}>${esc(p.name)} (${p.id})</option>`).join('')}</select></label>
      ${MG.suites?`<div class="mgsuites"><div class="faint xs">Suites to bring</div>${MG.suites.map(s=>`<label class="mgchk"><input type="checkbox" data-act="mg-suite" data-v="${s.id}" ${MG.suiteSel[s.id]!==false?'checked':''}><span>${esc(s.name)}</span></label>`).join('')}</div>`:''}</div>`:''}
    <div class="row end">${MG.plans?`<button class="btn" data-act="mg-connect">${ico('route',15)} Reconnect</button><button class="btn pri" data-act="mg-fetch" ${MG.plan&&!MG.busy?'':'disabled'}>${MG.busy==='fetch'?'<span class="spin"></span> Bringing the tests…':ico('import',16)+' Bring these tests'}</button>`:`<button class="btn pri" data-act="mg-connect" ${MG.busy?'disabled':''}>${MG.busy==='connect'?'<span class="spin"></span> Connecting…':ico('link',16)+' Connect'}</button>`}</div>`;
  const up=`<label class="mgdrop" for="mgDir">${ico('folder',28)}<b>Choose your RSAT folder</b><span class="faint sm">The working folder RSAT shows under Settings, with a folder per test case</span><input type="file" id="mgDir" webkitdirectory multiple hidden></label>
    <div class="row" style="justify-content:center"><label class="btn sm" for="mgFiles">${ico('file',14)} Or choose files (.xml, .xlsx, or a .zip)<input type="file" id="mgFiles" multiple accept=".xml,.axtr,.xlsx,.zip,.csv,.json" hidden></label></div>`;
  return `<section class="panel"><h2>Bring your RSAT tests</h2><p class="faint sm">RSAT keeps its tests in Azure DevOps: the Task Recorder recordings, the Excel parameter files and the order of the suites. Connect to bring them straight from there, or upload a copy of RSAT’s folder.</p>
   <div class="mgsrcs"><button class="mgsrcb ${src==='ado'?'on':''}" data-act="mg-src" data-v="ado">${ico('route',18)}<span><b>Connect to Azure DevOps</b><small>Recommended: brings the suites in their order</small></span></button><button class="mgsrcb ${src==='upload'?'on':''}" data-act="mg-src" data-v="upload">${ico('upload',18)}<span><b>Upload files</b><small>RSAT’s working folder, or a zip of it</small></span></button></div>
   ${src==='ado'?(bridgeOK===false?bridgeNote():'')+ado:up}
   ${n?`<div class="mgfiles">${ico('check',16)}<span><b>${recs} recording${recs===1?'':'s'}</b> and <b>${xl} parameter file${xl===1?'':'s'}</b> ready${MG.manifest?` from test plan “${esc(MG.manifest.plan.name)}”`:''}</span><span class="grow"></span><button class="linkbtn" data-act="mg-clear">Clear</button><button class="btn pri" data-act="mg-analyse" ${MG.busy?'disabled':''}>${MG.busy==='analyse'?'<span class="spin"></span> Reading the tests…':ico('spark',16)+' See what we found'}</button></div>`:''}</section>`}
/* 3 — what we found */
function mgFound(){const R=MG.result;if(!R)return mgBring();const K=R.pack,S=K.summary,P=R.profile;const own=S.cases-S.derived;
  const pc=(a,b)=>b?Math.round(100*a/b):0;
  const head=S.attention?`${S.ready+S.check} of ${S.cases} tests can move now. ${S.attention} need${S.attention===1?'s':''} a decision first.`:`All ${S.cases} tests can move to Avo Assure.`;
  const fixes=(P.fixes||[]).map(f=>`<div class="mgfix">${ico('alert',15)}<div class="grow"><b>${esc(f.key)}</b><small>${f.cases.length} test${f.cases.length===1?'':'s'}: ${f.cases.map(esc).join(', ')}</small></div></div>`).join('');
  const rules=(P.worklist||[]).map(r=>`<div class="mgfix">${ico('wand',15)}<div class="grow"><b>“${esc(r.example||r.key)}”</b><small>An action Avo can’t convert yet · ${r.cases} test${r.cases===1?'':'s'}${r.ids&&r.ids.length?`: ${r.ids.map(esc).join(', ')}`:''}</small></div></div>`).join('');
  return `<section class="panel mghero"><div><small>${esc(MG.manifest?`Azure DevOps · ${MG.manifest.plan.name}`:'Uploaded files')}</small><h2>${head}</h2><span>${S.cases} tests (${S.derived} use another test’s steps with their own data) · ${P.actions} recorded steps · ${Object.keys(K.outputs).length} value${Object.keys(K.outputs).length===1?'':'s'} passed between tests</span></div></section>
   <div class="mgtiles"><div class="mgtile ok"><b>${S.ready}</b><small>Ready</small><span>Moves as it is</span></div><div class="mgtile check"><b>${S.check}</b><small>Check in first run</small><span>Converted; watch the first run</span></div><div class="mgtile attention"><b>${S.attention}</b><small>Needs a decision</small><span>Someone decides a value or a check</span></div><div class="mgtile"><b>${pc(S.stepsReady,S.steps)}%</b><small>of steps convert as they are</small><span>${S.stepsCheck} to check, ${S.stepsAttention} to decide</span></div></div>
   <div class="mgbar"><i class="ok" style="flex:${S.ready}"></i><i class="check" style="flex:${S.check}"></i><i class="attention" style="flex:${S.attention}"></i></div>
   <div class="mg2"><section class="panel"><h3>${ico('alert',16)} What needs a decision</h3>${fixes||'<p class="faint sm">Nothing: no values picked by position, formulas or special checks.</p>'}
     ${rules?`<h3 class="mgh3">${ico('wand',16)} Actions Avo can’t convert yet</h3>${rules}<p class="faint xs">These come in marked “Needs review”: record the step once in Avo, or ask your Avo contact to add the rule.</p>`:''}</section>
    <section class="panel"><h3>${ico('list',16)} Suites</h3>${K.suites.map(s=>{const cs=s.cases.map(k=>K.cases.find(c=>c.key===k)).filter(Boolean);const n=l=>cs.filter(c=>c.status===l).length;return `<div class="mgsuite"><b>${esc(s.name)}</b><span class="faint xs">${cs.length} tests</span><div class="mgbar sm"><i class="ok" style="flex:${n('ok')}"></i><i class="check" style="flex:${n('check')}"></i><i class="attention" style="flex:${n('attention')}"></i></div></div>`}).join('')}
     ${P.data.testUsers.length?`<p class="faint xs mgnote">${ico('user',12)}<span>RSAT runs these tests as ${P.data.testUsers.map(esc).join(', ')}${P.data.companies.length?` in company ${P.data.companies.map(esc).join(', ')}`:''}.</span></p>`:''}
     ${P.legacyParams?`<p class="faint xs mgnote">${ico('alert',12)}<span>${P.legacyParams} parameter file${P.legacyParams>1?'s are':' is'} in RSAT’s old format: run “Upgrade parameter files” in RSAT and bring them again.</span></p>`:''}</section></div>
   <div class="row end"><button class="btn" data-act="mg-dl" data-v="html">${ico('dl',16)} Readiness report</button><button class="btn" data-act="mg-dl" data-v="csv">${ico('table',16)} Worklist for Excel</button><button class="btn pri" data-act="mg-step" data-v="import">${ico('arrow',16)} Choose what to import</button></div>`}
/* 4 — choose and import */
function mgImportView(){const R=MG.result;if(!R)return mgBring();const K=R.pack;const take=c=>MG.mode==='all'||c.status!=='attention';
  const ws=Object.values(st.workspaces);const target=MG.target||(W()&&W().id)||'';
  const own=K.cases.filter(c=>!c.derivedFrom);const n=own.filter(take).length;
  if(MG.imported)return `<section class="panel mgdone">${ico('check',30)}<h2>${MG.imported.cases} test${MG.imported.cases===1?'':'s'} imported into “${esc(MG.imported.project)}”</h2><p class="faint">${MG.imported.rows?`${MG.imported.rows} more set${MG.imported.rows===1?'':'s'} of data as extra rows. `:''}${MG.imported.lists?`${MG.imported.lists} execution list${MG.imported.lists===1?'':'s'} in Execute, one per RSAT suite.`:''}</p>
     <div class="row" style="justify-content:center"><button class="btn" data-act="mg-open" data-v="author">${ico('pen',16)} See them in Author</button><button class="btn" data-act="mg-open" data-v="execute">${ico('play',16)} Open Execute</button><button class="btn pri" data-act="mg-step" data-v="pilot">${ico('target',16)} Start a pilot</button></div></section>`;
  const row=c=>{const der=K.cases.filter(d=>d.derivedFrom===c.key);const open=MG.open[c.key];const nIss=c.issues.filter(i=>i.level!=='ok').length;
    return `<div class="mgrow ${take(c)?'':'off'}"><button class="mgrh" data-act="mg-open-case" data-v="${esc(c.key)}">${mgPill(c.status)}<b>${esc(c.adoId||'')}</b><span class="grow">${esc(c.title)}${der.length?` <span class="faint xs">+ ${der.length} data set${der.length>1?'s':''}</span>`:''}</span>${take(c)?'':'<span class="faint xs">not imported</span>'}<span class="faint xs">${nIss?`${nIss} note${nIss>1?'s':''}`:''}</span>${ico(open?'up':'down',14)}</button>
     ${open?`<div class="mgrb">${c.issues.length?c.issues.map(i=>`<div class="mgiss ${i.level}">${i.step?`<b>Step ${i.step}:</b> `:''}${esc(i.msg)}</div>`).join(''):'<div class="mgiss ok">Moves as it is.</div>'}${der.map(d=>`<div class="faint xs">Data set ${esc(d.adoId)} “${esc(d.title)}”: ${Object.entries(d.data).map(([k,v])=>`${esc(k)} = ${esc(v)}`).join(', ')}</div>`).join('')}</div>`:''}</div>`};
  return `<div class="mg2 wide"><section class="panel"><h3>Tests</h3><div class="mglist">${own.map(row).join('')}</div></section>
   <section class="panel mgside"><h3>Import</h3>
    <label class="fl"><span>Into project</span><select class="field" id="mgTarget">${ws.length?ws.map(x=>`<option value="${x.id}" ${x.id===target?'selected':''}>${esc(x.name)}</option>`).join(''):'<option value="">No project yet</option>'}</select></label>
    ${ws.length?'':`<p class="faint xs">Create a project first (Plan › New project), then come back.</p><button class="btn sm" data-act="mg-newproj">${ico('plus',14)} New project</button>`}
    <div class="mgopts"><label class="mgopt"><input type="radio" name="mgmode" data-act="mg-mode" data-v="ready" ${MG.mode==='ready'?'checked':''}><span><b>Ready and check-in-first-run tests</b><small>${own.filter(c=>c.status!=='attention').length} tests. Leave the rest until their decisions are made.</small></span></label>
     <label class="mgopt"><input type="radio" name="mgmode" data-act="mg-mode" data-v="all" ${MG.mode==='all'?'checked':''}><span><b>All ${own.length} tests</b><small>Steps that need a decision are marked “Needs review”; a run stops there so you can record them.</small></span></label>
     <label class="mgopt"><input type="checkbox" id="mgLists" ${MG.lists?'checked':''}><span><b>An execution list per suite</b><small>${K.suites.map(s=>esc(s.name)).join(', ')}</small></span></label></div>
    <button class="btn pri mgblock" data-act="mg-import" ${ws.length&&n?'':'disabled'}>${ico('import',16)} Import ${n} test${n===1?'':'s'}</button>
    <p class="faint xs">Importing again later updates the same tests instead of adding copies. Passwords never come across: Avo signs in with its own environments.</p></section></div>`}
/* 5 — pilot */
function mgPilot(){const w=MG.imported&&st.workspaces[MG.imported.wsId];if(!w)return mgImportView();const X=initExec(w);const lists=X.lists.filter(l=>l.rsatSuite);
  const L=lists.find(l=>l.id===MG.pilot.list)||lists[0];if(L&&!MG.pilot.list)MG.pilot.list=L.id;
  const run=MG.pilot.runId&&w.runs.find(r=>r.id===MG.pilot.runId);const env=L&&((envList(w).find(x=>x.id===L.config.env))||curEnv(w));
  let cmp=null;if(run&&run.state==='done'&&MG.pilot.rsat){const avo=RSAT2AVO.pilot.parseAvo(JSON.stringify({jobs:run.jobs.map(j=>({name:j.name,state:j.state,result:j.result}))}));cmp=RSAT2AVO.pilot.compare(MG.result.pack,L.rsatSuite,MG.pilot.rsat,avo);MG.pilot.cmp=cmp}
  const V={'same-pass':['Same: both passed','ok'],'same-fail':['Same: both failed','check'],'avo-only-pass':['Avo passed, RSAT failed','check'],'avo-only-fail':['Avo failed, RSAT passed','attention'],missing:['Not run on both','none']};
  return `<section class="panel"><h2>Pilot: one suite on both tools</h2><p class="faint sm">Run a suite in Avo Assure and compare it with RSAT’s last results. When the outcomes match, that suite can switch.</p>
   <div class="mgpil"><div class="mgpc"><span class="mgn">1</span><div><b>Choose the suite</b><select class="field" id="mgPList">${lists.map(l=>`<option value="${l.id}" ${L&&l.id===L.id?'selected':''}>${esc(l.name)} (${l.cases.length})</option>`).join('')}</select>
      <small class="faint">${env?`Runs on environment “${esc(env.name)}”`:'No environment yet: add one under Settings › Environments'}</small></div></div>
    <div class="mgpc"><span class="mgn">2</span><div><b>Run it in Avo Assure</b>${run?`<span class="mgpill ${run.state==='running'?'none':run.jobs.some(j=>j.state==='failed')?'attention':'ok'}">${run.state==='running'?`Running · ${run.jobs.filter(j=>['passed','failed','skipped'].includes(j.state)).length} of ${run.jobs.length}`:`${run.jobs.filter(j=>j.state==='passed').length} passed, ${run.jobs.filter(j=>j.state==='failed').length} failed`}</span>`:''}
      <button class="btn ${run?'':'pri'}" data-act="mg-run" ${L&&!(run&&run.state==='running')?'':'disabled'}>${ico('play',16)} ${run?'Run again':'Run the suite'}</button></div></div>
    <div class="mgpc"><span class="mgn">3</span><div><b>RSAT’s results</b>${MG.pilot.rsat?`<span class="mgpill ok">${Object.keys(MG.pilot.rsat).length} results ${esc(MG.pilot.rsatFrom)}</span>`:''}
      <div class="row">${MG.conn.token&&MG.plan?`<button class="btn" data-act="mg-rsat-ado" ${MG.busy?'disabled':''}>${MG.busy==='results'?'<span class="spin"></span> Reading…':ico('route',15)+' Get them from Azure DevOps'}</button>`:''}<label class="btn" for="mgRsatCsv">${ico('upload',15)} Upload results (CSV)<input type="file" id="mgRsatCsv" accept=".csv" hidden></label></div>
      <small class="faint">CSV: Azure DevOps › Test Plans › Runs › export, with test case ID and outcome.</small></div></div></div></section>
   ${cmp?`<section class="panel mgcmp ${cmp.differ?'bad':'good'}"><div class="mgcmph">${ico(cmp.differ?'alert':'check',24)}<div><h2>${cmp.differ?`${cmp.differ} test${cmp.differ>1?'s':''} behave${cmp.differ>1?'':'s'} differently`:cmp.missing?'Same outcome for every test run on both':`Suite “${esc(cmp.suite)}” behaves the same on both`}</h2><span>${cmp.agree} of ${cmp.rows.length} same outcome · ${cmp.missing} not run on both</span></div></div>
     <div class="mgct"><div class="mgcr h"><span>Test</span><span>RSAT</span><span>Avo Assure</span><span>Result</span></div>${cmp.rows.map(r=>`<div class="mgcr"><span><b>${esc(r.id)}</b> ${esc(r.title)}</span><span>${r.rsat?`<span class="mgpill ${/^pass/i.test(r.rsat.outcome)?'ok':'attention'}">${esc(r.rsat.outcome)}</span>`:'<span class="mgpill none">none</span>'}</span><span>${r.avo?`<span class="mgpill ${r.avo.passed?'ok':'attention'}">${r.avo.passed?'Passed':'Failed'}</span>${r.avo.reason?`<small>${esc(r.avo.reason)}</small>`:''}`:'<span class="mgpill none">none</span>'}</span><span><span class="mgpill ${V[r.verdict][1]}">${V[r.verdict][0]}</span></span></div>`).join('')}</div>
     <div class="row end"><button class="btn" data-act="mg-dl" data-v="pilot">${ico('dl',16)} Pilot report</button></div></section>`:''}`}
/* actions */
function mgDownload(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
async function mgReadFiles(list){const out=[];for(const f of list){const path=f.webkitRelativePath||f.name;
    if(/\.zip$/i.test(f.name)){const z=await JSZip.loadAsync(await f.arrayBuffer());for(const [p,e] of Object.entries(z.files)){if(e.dir||!/\.(xml|axtr|xlsx|csv|json)$/i.test(p))continue;out.push({path:p,data:await e.async('uint8array')})}}
    else if(/\.(xml|axtr|xlsx|csv|json)$/i.test(f.name))out.push({path,data:new Uint8Array(await f.arrayBuffer())})}return out}
async function mgConnect(){const C=MG.conn;C.url=(document.getElementById('mgUrl')||{}).value||C.url;C.project=(document.getElementById('mgProj')||{}).value||C.project;const t=(document.getElementById('mgTok')||{}).value;if(t&&!/^•+$/.test(t))C.token=t;
  if(!(await checkBridge(true))){MG.err='The live recorder isn’t running on this computer, so Avo can’t reach Azure DevOps. Start it (Start Live Recorder.bat) and try again, or upload the files instead.';render();return}
  MG.busy='connect';MG.err='';render();const r=await bridge('/mig/ado/plans',{conn:{url:C.url.trim(),project:C.project.trim(),token:C.token}},60000).catch(e=>({ok:false,reason:e.message}));MG.busy='';
  if(!r.ok){MG.err=r.reason;render();return}MG.plans=r.plans;if(!r.plans.length)MG.err='This project has no test plans.';audit('Migration',`Connected to Azure DevOps (${C.project}) to bring RSAT tests`,W());render()}
async function mgLoadSuites(){MG.suites=null;MG.suiteSel={};if(!MG.plan){render();return}const r=await bridge('/mig/ado/suites',{conn:MG.conn,plan:MG.plan},60000).catch(e=>({ok:false,reason:e.message}));if(!r.ok){MG.err=r.reason;render();return}MG.suites=r.suites;render()}
async function mgFetch(){MG.busy='fetch';MG.err='';render();const only=(MG.suites||[]).filter(s=>MG.suiteSel[s.id]!==false).map(s=>s.id);
  const r=await bridge('/mig/ado/fetch',{conn:MG.conn,plan:MG.plan,suites:only},600000).catch(e=>({ok:false,reason:e.message}));MG.busy='';
  if(!r.ok){MG.err=r.reason;render();return}MG.manifest=r.manifest;MG.files=r.files.map(f=>({path:f.path,data:Uint8Array.from(atob(f.b64),ch=>ch.charCodeAt(0))}));MG.result=null;render()}
async function mgAnalyse(){MG.busy='analyse';MG.err='';render();try{MG.result=await RSAT2AVO.analyze(MG.files,{manifest:MG.manifest||null,input:MG.manifest?`Azure DevOps · ${MG.manifest.plan.name}`:'Uploaded files'});
    if(!MG.result.pack.cases.length)throw new Error('No RSAT recordings or parameter files were found in what you brought. Choose RSAT’s working folder, or the attachments of the test cases.');
    MG.mode=MG.result.pack.summary.attention?'ready':'all';MG.imported=null;audit('Migration',`Read ${MG.result.pack.summary.cases} RSAT tests: ${MG.result.pack.summary.ready} ready, ${MG.result.pack.summary.check} to check, ${MG.result.pack.summary.attention} need a decision`,W());MG.step='found'}
  catch(e){MG.err=e.message}MG.busy='';render()}
function mgDoImport(){const id=(document.getElementById('mgTarget')||{}).value;const w=st.workspaces[id];if(!w){MG.err='Choose the project to import into.';render();return}
  MG.lists=!!(document.getElementById('mgLists')||{}).checked;st.ws=w.id;const before=new Set(w.author?w.author.cases.map(c=>c.id):[]);
  rmPending=MG.result.pack;rmImport(w,MG.mode,MG.lists);
  const cs=w.author.cases.filter(c=>c.migKey&&MG.result.pack.cases.some(p=>p.key===c.migKey));const rows=MG.result.pack.cases.filter(c=>c.derivedFrom&&cs.some(x=>x.migKey===c.derivedFrom)).length;
  MG.imported={wsId:w.id,project:w.name,cases:cs.length,rows,lists:MG.lists?initExec(w).lists.filter(l=>l.rsatSuite).length:0,newCases:cs.filter(c=>!before.has(c.id)).length};
  (st.migrations=st.migrations||[]).unshift({at:isoNow(),by:who(),tool:MG.tool,project:w.name,summary:MG.result.pack.summary});st.view='migrate';save();render()}
async function mgRun(){MG.pilot._done=false;const w=st.workspaces[MG.imported.wsId];const X=initExec(w);const L=X.lists.find(l=>l.id===MG.pilot.list);if(!L)return;st.ws=w.id;await xExecute(w,L);const r=w.runs.find(x=>x.list===L.id);if(r)MG.pilot.runId=r.id;render()}
setInterval(()=>{if(st&&st.view==='migrate'&&MG.step==='pilot'&&MG.pilot.runId){const w=MG.imported&&st.workspaces[MG.imported.wsId];const r=w&&w.runs.find(x=>x.id===MG.pilot.runId);if(r&&(r.state==='running'||!MG.pilot._done)){if(r.state!=='running')MG.pilot._done=true;render()}}},1500);
document.addEventListener('click',async e=>{const a=e.target.closest('[data-act]');if(!a||!st||!st.session)return;const act=a.dataset.act;
  if(act==='nav-migrate'){e.stopImmediatePropagation();st.view='migrate';save();render();return}
  if(!/^mg-/.test(act))return;e.stopImmediatePropagation();const v=a.dataset.v;
  switch(act){
   case 'mg-step':mgGo(v);return;
   case 'mg-tool':MG.tool=v;MG.step='bring';MG.err='';render();return;
   case 'mg-there':if(v==='playwright'){if(!W()){toast('Open a project first');return}st.view='author';render();setTimeout(()=>{const b=document.querySelector('[data-act="pw-open"]');if(b)b.click()},50)}else{st.view='plan';if(W()){U().step=1;U().mode='upload'}render()}return;
   case 'mg-want':{const t=MG_TOOLS.find(x=>x.k===v);(st.migRequests=st.migRequests||[]).push({tool:v,at:isoNow(),by:who()});audit('Migration',`Asked for migration from ${t.full}`,W());save();toast(`Thanks: we’ve noted that you need ${t.name}.`);return}
   case 'mg-src':MG.source=v;MG.err='';render();return;
   case 'mg-connect':MG.plans=null;MG.plan=null;MG.suites=null;await mgConnect();return;
   case 'mg-fetch':await mgFetch();return;
   case 'mg-clear':MG.files=[];MG.manifest=null;MG.result=null;render();return;
   case 'mg-analyse':await mgAnalyse();return;
   case 'mg-open-case':MG.open[v]=!MG.open[v];render();return;
   case 'mg-mode':MG.mode=v;render();return;
   case 'mg-import':mgDoImport();return;
   case 'mg-open':st.ws=MG.imported.wsId;st.view=v;if(v==='execute'){const X=initExec(W());const L=X.lists.find(l=>l.rsatSuite);if(L)X.sel=L.id}save();render();return;
   case 'mg-newproj':st.view='create';render();return;
   case 'mg-run':await mgRun();return;
   case 'mg-rsat-ado':{MG.busy='results';render();const r=await bridge('/mig/ado/results',{conn:MG.conn,plan:MG.plan},120000).catch(e=>({ok:false,reason:e.message}));MG.busy='';if(!r.ok){MG.err=r.reason;render();return}MG.pilot.rsat=r.results;MG.pilot.rsatFrom='from Azure DevOps';render();return}
   case 'mg-dl':{const K=MG.result&&MG.result.pack;if(v==='html')mgDownload('rsat-readiness.html',RSAT2AVO.report.readinessHTML(K),'text/html');if(v==='csv')mgDownload('rsat-readiness.csv',RSAT2AVO.report.readinessCSV(K),'text/csv');
     if(v==='pilot'&&MG.pilot.cmp)mgDownload('rsat-pilot.html',RSAT2AVO.pilot.pilotHTML(MG.pilot.cmp,{when:new Date().toISOString().slice(0,16).replace('T',' '),rsatSource:MG.pilot.rsatFrom,avoSource:'Avo Assure run in this project'}),'text/html');return}
  }},true);
document.addEventListener('change',async e=>{const t=e.target;if(!st||st.view!=='migrate')return;
  if(t.id==='mgDir'||t.id==='mgFiles'){if(!t.files.length)return;MG.busy='read';render();try{MG.files=MG.files.concat(await mgReadFiles([...t.files]));MG.manifest=MG.manifest||null;MG.result=null}catch(x){MG.err='Couldn’t read those files: '+x.message}MG.busy='';render();return}
  if(t.id==='mgPlan'){MG.plan=t.value||null;MG.files=[];MG.manifest=null;MG.result=null;await mgLoadSuites();return}
  if(t.dataset.act==='mg-suite'){MG.suiteSel[t.dataset.v]=t.checked;return}
  if(t.id==='mgTarget'){MG.target=t.value;return}
  if(t.id==='mgLists'){MG.lists=t.checked;return}
  if(t.id==='mgPList'){MG.pilot.list=t.value;MG.pilot.runId=null;render();return}
  if(t.id==='mgRsatCsv'&&t.files[0]){try{MG.pilot.rsat=RSAT2AVO.pilot.parseRsatCsv(await t.files[0].text());MG.pilot.rsatFrom=`from ${t.files[0].name}`}catch(x){MG.err='That file isn’t an RSAT results CSV: '+x.message}render();return}
  if(['mgUrl','mgProj','mgTok'].includes(t.id)){if(t.id==='mgUrl')MG.conn.url=t.value;if(t.id==='mgProj')MG.conn.project=t.value;if(t.id==='mgTok'&&!/^•+$/.test(t.value))MG.conn.token=t.value}},true);
