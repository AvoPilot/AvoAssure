/* ===== ext20: Execute and Insights ===== */
const XBROWSERS=[['chromium','Chromium'],['chrome','Chrome'],['msedge','Edge'],['firefox','Firefox'],['webkit','Safari (WebKit)']];
const XPROFILES=['Functional','Smoke','Regression','Sanity','End-to-end','UAT'];
const XFAIL=[['continue','Continue'],['halt','Halt'],['rerun','Re-run']];
const xid=()=>Math.random().toString(36).slice(2,9);
const isoNow=()=>new Date().toISOString();
const fmtT=iso=>{try{const d=new Date(iso);return d.toLocaleDateString(undefined,{day:'2-digit',month:'short'})+' '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}catch(e){return iso}};
const fmtDur=ms=>{if(!ms&&ms!==0)return '–';const s=Math.round(ms/1000);return s<60?s+'s':Math.floor(s/60)+'m '+(s%60)+'s'};
function initExec(w){if(!w.exec)w.exec={folders:[],lists:[],sel:null,tab:'config',audit:[],q:''};if(!w.runs)w.runs=[];return w.exec}
function xList(w){const X=initExec(w);return X.lists.find(l=>l.id===X.sel)||null}
function xAudit(w,action,detail,list){const X=initExec(w);X.audit.unshift({at:isoNow(),user:who(),action,detail:detail||'',list:list?list.name:''});X.audit=X.audit.slice(0,2000);try{audit(action,detail,w)}catch(e){}}
function xDefaults(){return {browsers:['chromium'],parallel:2,headless:true,screenshots:'failures',retries:1,timeoutSecs:10,verify:true,delaySecs:0.3,env:null,email:{on:false,to:'',when:'always',pdf:true}}}
function xCase(w,id){return (w.author&&w.author.cases||[]).find(c=>c.id===id)}
function xTest(w,c){return c&&c.planId&&(w.tests||[]).find(t=>t.id===c.planId)}
function xRisk(w,c){const t=xTest(w,c);return t?{score:t.top||0,pr:t.pr||'Medium'}:{score:0,pr:'–'}}
function xHash(w,c){try{const els=new Set();c.groups.forEach(g=>g.steps.forEach(s=>s.el&&els.add(s.el)));return JSON.stringify([c.groups.map(g=>g.steps.map(s=>[s.a,s.el,s.val,s.col,s.out])),[...els].map(id=>{const e=elById(w,id);return e?[e.name,e.type,e.expr||'',e.status||'']:null}),c.table&&tbl(w,c.table)?tbl(w,c.table).rows:null]).split('').reduce((h,ch)=>(h*31+ch.charCodeAt(0))|0,0)}catch(e){return 0}}

/* ---------- building what the runner executes (no secrets: ${VAR} stays a placeholder) ---------- */
function xRows(w,c){const t=c&&c.table&&tbl(w,c.table);return t?t.rows:[]}
function xValue(w,c,s,row){let v;if(s.col){const t=tbl(w,c.table);const r=row||(t&&t.rows.find(r=>r.kind==='positive'))||(t&&t.rows[0]);v=r?String(r.v[s.col]??''):''}else v=s.val||'';
  return v.replace(/^\{Environment URL\}$/,'${BASE_URL}').replace(/^\{User\}$/,'${USER}').replace(/^\{Password\}$/,'${PASSWORD}')}
function xPlan(w,c,row){const lp=livePlan(w,c);return lp.plan.map(p=>{const s=p.s;const g=c.groups.find(x=>x.id===p.gid);const exp=g&&g.desc?String(g.desc).replace(/^Expected:\s*/i,''):'';const tg=liveTarget(w,s);
  return {a:s.a,target:tg,value:xValue(w,c,s,row),out:s.out||'',optional:!!s.optional,label:(p.lib?p.lib+' · ':'')+stepWords(w,s),group:p.gname||'',expected:exp,el:s.el||null}})}
function xJobs(w,L){const jobs=[];L.cases.forEach(item=>{const c=xCase(w,item.id);if(!c)return;const rows=xRows(w,c);
  if(item.input==='all'&&rows.length){rows.forEach((r,i)=>jobs.push({id:c.id+'#'+(r.id||i),caseId:c.id,name:`${c.name} · ${r.kind||'row '+(i+1)}`,plan:xPlan(w,c,r),onFailure:item.onFailure||'inherit'}))}
  else{const r=item.input&&item.input!=='default'?rows.find(x=>x.id===item.input):null;jobs.push({id:c.id,caseId:c.id,name:c.name+(r?` · ${r.kind||'row'}`:''),plan:xPlan(w,c,r),onFailure:item.onFailure||'inherit'})}});return jobs}
function xEnvVars(w,L){const e=(envList(w).find(x=>x.id===L.config.env))||curEnv(w);if(!e)return {};const v={BASE_URL:(e.url||'').replace(/\/$/,''),USER:e.user||'',PASSWORD:envSecrets[e.id+':pw']||'',COMPANY:e.company||''};(e.vars||[]).forEach(x=>{v[x.k]=x.secret?(envSecrets[e.id+':'+x.k]||''):x.v});return v}

/* ---------- preflight: readiness, impact analysis, self-healing ---------- */
function xReadiness(w,L){const out=[];const env=(envList(w).find(x=>x.id===L.config.env))||curEnv(w);const vars=xEnvVars(w,L);
  out.push(env?{ok:true,t:`Environment: ${env.name} (${env.url})`}:{ok:false,t:'No environment selected. Add one in Author › Environments, then pick it in Configuration.'});
  if(env&&!vars.PASSWORD)out.push({ok:false,t:`No password in memory for ${env.name}. Enter it in the environment (it is never saved).`});
  out.push(bridgeOK?{ok:true,t:'Live recorder is running'}:{ok:false,t:'Live recorder is not running. Start “Start Live Recorder.bat”.'});
  if(!L.cases.length)out.push({ok:false,t:'The list has no test cases'});
  L.cases.forEach(item=>{const c=xCase(w,item.id);if(!c){out.push({ok:false,t:'A test case in this list was deleted'});return}const n=caseIssues(w,c);if(n)out.push({ok:false,t:`${c.name}: ${n} incomplete step${n>1?'s':''}`});
    const plan=xPlan(w,c);const outs=new Set();plan.forEach(p=>{const m=(p.value||'').match(/\{\{([^}]+)\}\}/);if(m&&!outs.has(m[1])&&!(w.runOutputs||{})[m[1]])out.push({ok:false,warn:true,t:`${c.name}: uses {{${m[1]}}} before it is saved — make sure the case that saves it runs first`});if(p.out)outs.add(p.out);if(['Enter','Select'].includes(p.a)&&!p.value&&!p.optional)out.push({ok:false,warn:true,t:`${c.name}: no data for “${p.target.name}”`})})});
  if(out.every(x=>x.ok))out.push({ok:true,t:'All test cases are complete, with data for every field'});return out}
function xImpact(w,L){const last=w.runs.filter(r=>r.list===L.id&&r.state==='done')[0];const since=last?last.startedAt:null;const A=w.author;
  return L.cases.map(item=>{const c=xCase(w,item.id);if(!c)return null;const rk=xRisk(w,c);const reasons=[];
    const h=xHash(w,c);const prevH=(L.hashes||{})[c.id];if(!prevH)reasons.push('Never run in this list');else if(prevH!==h)reasons.push('Steps, elements or data changed since the last run');
    const els=new Set();c.groups.forEach(g=>g.steps.forEach(s=>s.el&&els.add(s.el)));
    (A.heals||[]).forEach(hh=>{if([...els].some(id=>{const e=elById(w,id);return e&&e.name===hh.el}))reasons.push(`Element “${hh.el}” was self-healed (${hh.conf}% confidence)`)});
    [...els].forEach(id=>{const e=elById(w,id);if(e&&e.status==='retired')reasons.push(`Element “${e.name}” was removed from the application`)});
    const lastJob=last&&last.jobs.find(j=>j.id===c.id||j.id.startsWith(c.id+'#'));if(lastJob&&lastJob.state!=='passed')reasons.push('Failed in the last run');
    const level=reasons.some(r=>/removed|Failed/.test(r))?'High':reasons.length?'Medium':'Low';
    return {c,rk,reasons,level,rec:level==='High'?'Review before running':level==='Medium'?'Run first':'No change'}}).filter(Boolean).sort((a,b)=>({High:0,Medium:1,Low:2}[a.level]-{High:0,Medium:1,Low:2}[b.level])||b.rk.score-a.rk.score)}

/* ---------- running ---------- */
let xPoll=null;
async function xExecute(w,L,opts){opts=opts||{};if(!bridgeOK){await checkBridge();if(!bridgeOK){toast('Start the live recorder first (Start Live Recorder.bat)');return}}
  const jobs=xJobs(w,L);if(!jobs.length){toast('Add test cases to the list first');return}
  const cfg=L.config;const id='R'+Date.now().toString(36);const env=(envList(w).find(x=>x.id===cfg.env))||curEnv(w);
  const run={id,list:L.id,listName:L.name,folder:L.folder,profile:L.profile,onFailure:L.onFailure,kind:opts.heal?'preflight':'run',startedAt:isoNow(),state:'running',config:JSON.parse(JSON.stringify(cfg)),env:env?env.name:'',by:who(),jobs:jobs.map(j=>({id:j.id,caseId:j.caseId,name:j.name,state:'queued'}))};
  w.runs.unshift(run);w.runs=w.runs.slice(0,60);
  const r=await bridge('/batch',{runId:id,jobs:jobs.map(j=>({id:j.id,name:j.name,plan:j.plan})),browsers:cfg.browsers,workers:cfg.parallel,headless:opts.heal?true:cfg.headless,onFailure:L.onFailure,retries:cfg.retries,verify:cfg.verify,delayMs:Math.round((cfg.delaySecs??0.3)*1000),timeoutMs:(cfg.timeoutSecs||10)*1000,screenshots:cfg.screenshots,env:xEnvVars(w,L)},20000).catch(e=>({ok:false,reason:e.message}));
  if(!r||!r.ok){run.state='done';run.error=(r&&r.reason)||'The live recorder did not answer';save();render();toast(run.error);return}
  xAudit(w,opts.heal?'Preflight':'Execution started',`${L.name}: ${jobs.length} test case${jobs.length>1?'s':''} on ${cfg.browsers.join(', ')}${cfg.headless?' (headless)':''}, ${cfg.parallel} in parallel`,L);
  save();render();xWatch(w,run,L,opts)}
function xWatch(w,run,L,opts){clearInterval(xPoll);xPoll=setInterval(async()=>{const s=await bridge('/batch?run='+run.id,null,8000).catch(()=>null);if(!s||!s.ok)return;
  run.jobs=s.jobs.map(j=>({id:j.id,key:j.key,caseId:(j.id||'').split('#')[0],name:j.name,browser:j.browser,state:j.state,attempt:j.attempt,history:j.history,result:j.result}));
  if(s.state==='done'){clearInterval(xPoll);run.state='done';run.endedAt=isoNow();xFinish(w,run,L,opts)}
  if(st.view==='execute'||st.view==='insights'){const keep=document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.xright');if(!keep)render()}},1500)}
function xFinish(w,run,L,opts){const pass=run.jobs.filter(j=>j.state==='passed').length,fail=run.jobs.filter(j=>j.state==='failed').length;
  L.hashes=L.hashes||{};L.cases.forEach(i=>{const c=xCase(w,i.id);if(c)L.hashes[c.id]=xHash(w,c)});
  /* self-healing: steps that only worked with a different locator update the repository */
  let healed=0;run.jobs.forEach(j=>(j.result&&j.result.steps||[]).forEach(s=>{if(s.healed&&s.expr){const c=xCase(w,j.caseId);const p=c&&xPlan(w,c)[s.i];const e=p&&p.el&&elById(w,p.el);if(e&&e.expr!==s.expr){const from=e.expr||'name';e.expr=s.expr;w.author.heals=w.author.heals||[];w.author.heals.unshift({el:e.name,screen:e.screen,from,to:s.expr,conf:90,why:'Found by its business name during '+(opts&&opts.heal?'preflight':'execution')+'; stored locator updated.',at:now()});healed++;(run.heals=run.heals||[]).push({el:e.name,screen:e.screen||'',from,to:s.expr,test:j.name})}}}));
  run.healed=healed;
  /* outputs carry to later runs */
  run.jobs.forEach(j=>Object.assign(w.runOutputs=w.runOutputs||{},(j.result&&j.result.outputs)||{}));
  xAudit(w,opts&&opts.heal?'Preflight finished':'Execution finished',`${L.name}: ${pass} passed, ${fail} failed${healed?`, ${healed} locator${healed>1?'s':''} healed`:''}`,L);
  if(opts&&opts.heal){L.preflightRun=run.id}
  if(!(opts&&opts.heal)&&L.config.email&&L.config.email.on&&(L.config.email.when==='always'||fail))xEmail(w,run,L);
  save();render();toast(`${L.name}: ${pass} passed, ${fail} failed`)}
async function xStop(w,run){await bridge('/batch/stop',{runId:run.id}).catch(()=>{});xAudit(w,'Execution stopped',run.listName,xList(w));toast('Stopping…')}

/* ---------- email (via the recorder's SMTP settings; falls back to your mail app) ---------- */
let xSmtpPw='';
async function xEmail(w,run,L){const to=(L.config.email.to||'').trim();if(!to){toast('Add email recipients in Configuration');return}const S=xSummary(w,run);const html=xReportHTML(w,run,{business:true,shots:false});
  const smtp=w.exec.smtp||{};let sent=false;
  if(smtp.host){const r=await bridge('/mail',{smtp:{...smtp,pass:xSmtpPw},to,subject:`[Avo Assure] ${run.listName}: ${S.pass} passed, ${S.fail} failed`,html,attach:L.config.email.pdf?[{filename:`${run.listName}-report.html`,content:xReportHTML(w,run,{business:true,shots:true})}]:[]},30000).catch(e=>({ok:false,reason:e.message}));sent=r&&r.ok;xAudit(w,'Email',sent?`Report sent to ${to}`:`Email failed: ${(r&&r.reason)||'no answer'}`,L)}
  if(!sent){const body=`${run.listName} — ${run.profile}\n${fmtT(run.startedAt)}\n\nPassed: ${S.pass}  Failed: ${S.fail}  Pass rate: ${S.rate}%\nRelease confidence: ${S.conf}%\n\n${S.lines.join('\n')}\n\nFull report: open Insights in Avo Assure.`;window.open(`mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`[Avo Assure] ${run.listName}: ${S.pass} passed, ${S.fail} failed`)}&body=${encodeURIComponent(body)}`);xAudit(w,'Email','Summary opened in the mail app for '+to,L)}}

/* ---------- scheduler (runs while Avo Assure is open; CI files for unattended runs) ---------- */
function xNextRun(s){if(!s||s.mode==='off')return null;const n=new Date();const [hh,mm]=(s.at||'09:00').split(':').map(Number);
  if(s.mode==='once'){const d=new Date(`${s.date||n.toISOString().slice(0,10)}T${s.at||'09:00'}`);return d>n?d.toISOString():null}
  for(let k=0;k<8;k++){const d=new Date(n);d.setDate(n.getDate()+k);d.setHours(hh,mm,0,0);if(d<=n)continue;const day=d.getDay();if(s.mode==='weekdays'&&(day===0||day===6))continue;if(s.mode==='weekly'&&day!==+(s.day||1))continue;return d.toISOString()}return null}
function xCron(s){if(!s||s.mode==='off')return '';const [hh,mm]=(s.at||'09:00').split(':').map(Number);return s.mode==='daily'?`${mm} ${hh} * * *`:s.mode==='weekdays'?`${mm} ${hh} * * 1-5`:s.mode==='weekly'?`${mm} ${hh} * * ${s.day||1}`:''}
setInterval(()=>{try{if(!st||!st.workspaces)return;Object.entries(st.workspaces).forEach(([i,w])=>{if(!w||!w.exec)return;w.exec.lists.forEach(L=>{const s=L.schedule;if(!s||s.mode==='off'||!s.next)return;if(new Date(s.next)<=new Date()&&!w.runs.some(r=>r.list===L.id&&r.state==='running')){s.last=isoNow();s.next=s.mode==='once'?null:xNextRun(s);if(s.mode==='once')s.mode='off';xAudit(w,'Scheduled run',L.name,L);const cur=st.ws;st.ws=i;xExecute(w,L).finally(()=>{st.ws=cur});save()}})})}catch(e){}},30000);

/* ---------- CI / Docker / Harness files ---------- */
function xPackage(w,L){const jobs=xJobs(w,L);return {name:L.name,project:w.name,profile:L.profile,onFailure:L.onFailure,exportedAt:isoNow(),config:{browsers:L.config.browsers,parallel:L.config.parallel,headless:true,retries:L.config.retries,verify:L.config.verify,delayMs:Math.round((L.config.delaySecs??0.3)*1000),timeoutMs:(L.config.timeoutSecs||10)*1000,screenshots:L.config.screenshots},jobs:jobs.map(j=>({id:j.id,name:j.name,plan:j.plan.map(({el,...p})=>p)}))}}
function xSlug(s){return String(s||'execution').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'execution'}
function xCiFiles(w,L){const f=xSlug(L.name)+'.avo.json';const cron=xCron(L.schedule);const br=L.config.browsers.filter(b=>['chromium','firefox','webkit'].includes(b));const inst=`npx playwright install --with-deps ${(br.length?br:['chromium']).join(' ')}`;
  const run=`node avo/recorder-bridge.js --run avo/${f} --out avo-reports`;
  return {
  package:{name:f,lang:'json',text:JSON.stringify(xPackage(w,L),null,2)},
  ado:{name:'azure-pipelines.yml',lang:'yaml',text:`# Avo Assure: ${L.name}
trigger: none
${cron?`schedules:\n  - cron: "${cron}"\n    displayName: ${L.name}\n    branches: { include: [ main ] }\n    always: true\n`:''}pool:
  vmImage: ubuntu-latest
variables:
  - group: avo-assure-secrets   # AVO_BASE_URL, AVO_USER, AVO_PASSWORD (secret)
steps:
  - task: NodeTool@0
    inputs: { versionSpec: '20.x' }
  - script: |
      cd avo && npm init -y >/dev/null && npm install playwright
      ${inst}
    displayName: Install the Avo Assure runner
  - script: ${run}
    displayName: Run ${L.name}
    env:
      AVO_BASE_URL: $(AVO_BASE_URL)
      AVO_USER: $(AVO_USER)
      AVO_PASSWORD: $(AVO_PASSWORD)
  - task: PublishTestResults@2
    condition: always()
    inputs: { testResultsFormat: JUnit, testResultsFiles: avo-reports/junit.xml }
  - publish: avo-reports
    artifact: avo-assure-report
    condition: always()
`},
  gha:{name:'.github/workflows/avo-assure.yml',lang:'yaml',text:`name: Avo Assure - ${L.name}
on:
  workflow_dispatch:
${cron?`  schedule:\n    - cron: "${cron}"\n`:''}jobs:
  run:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: cd avo && npm init -y && npm install playwright && ${inst}
      - run: ${run}
        env:
          AVO_BASE_URL: \${{ secrets.AVO_BASE_URL }}
          AVO_USER: \${{ secrets.AVO_USER }}
          AVO_PASSWORD: \${{ secrets.AVO_PASSWORD }}
      - uses: actions/upload-artifact@v4
        if: always()
        with: { name: avo-assure-report, path: avo-reports }
`},
  jenkins:{name:'Jenkinsfile',lang:'groovy',text:`pipeline {
  agent any
${cron?`  triggers { cron('${cron}') }\n`:''}  environment {
    AVO_BASE_URL = credentials('avo-base-url')
    AVO_USER     = credentials('avo-user')
    AVO_PASSWORD = credentials('avo-password')
  }
  stages {
    stage('Install') { steps { sh 'cd avo && npm init -y && npm install playwright && ${inst}' } }
    stage('Run ${L.name}') { steps { sh '${run}' } }
  }
  post { always { junit 'avo-reports/junit.xml'; archiveArtifacts 'avo-reports/**' } }
}
`},
  gitlab:{name:'.gitlab-ci.yml',lang:'yaml',text:`avo-assure:
  image: mcr.microsoft.com/playwright:v1.49.0-jammy
  script:
    - cd avo && npm init -y && npm install playwright && cd ..
    - ${run}
  artifacts:
    when: always
    paths: [ avo-reports ]
    reports: { junit: avo-reports/junit.xml }
`},
  docker:{name:'Dockerfile',lang:'docker',text:`# Avo Assure runner image
FROM mcr.microsoft.com/playwright:v1.49.0-jammy
WORKDIR /avo
RUN npm init -y >/dev/null && npm install playwright
COPY recorder-bridge.js ${f} ./
# Secrets come from the environment at run time, never from the image:
#   docker run --rm -e AVO_BASE_URL -e AVO_USER -e AVO_PASSWORD -v "$PWD/avo-reports:/avo/avo-reports" avo-assure-runner
CMD ["node", "recorder-bridge.js", "--run", "${f}", "--out", "avo-reports"]
`},
  compose:{name:'docker-compose.yml',lang:'yaml',text:`services:
  avo-assure:
    build: .
    environment:
      - AVO_BASE_URL
      - AVO_USER
      - AVO_PASSWORD
    volumes:
      - ./avo-reports:/avo/avo-reports
`},
  harness:{name:'harness-pipeline.yaml',lang:'yaml',text:`pipeline:
  name: Avo Assure ${L.name}
  identifier: avo_assure_${xSlug(L.name).replace(/-/g,'_')}
  stages:
    - stage:
        name: Test
        identifier: test
        type: CI
        spec:
          cloneCodebase: true
          execution:
            steps:
              - step:
                  type: Run
                  name: Run ${L.name}
                  identifier: run_avo
                  spec:
                    image: mcr.microsoft.com/playwright:v1.49.0-jammy
                    shell: Bash
                    command: |
                      cd avo && npm init -y && npm install playwright && cd ..
                      ${run}
                    envVariables:
                      AVO_BASE_URL: <+secrets.getValue("avo_base_url")>
                      AVO_USER: <+secrets.getValue("avo_user")>
                      AVO_PASSWORD: <+secrets.getValue("avo_password")>
                    reports:
                      type: JUnit
                      spec:
                        paths: [ avo-reports/junit.xml ]
${cron?`  # Add a Cron trigger in Harness with: ${cron}\n`:''}`}}}
function xDownload(name,text,type){const b=new Blob([text],{type:type||'text/plain'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name.split('/').pop();document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}

/* ---------- Execute view ---------- */
function xTree(w,X,mode){const q=(X.q||'').toLowerCase();const lists=X.lists.filter(l=>!q||l.name.toLowerCase().includes(q));const runsOf=l=>w.runs.filter(r=>r.list===l.id&&r.kind!=='preflight');
  const lrow=l=>{const last=runsOf(l)[0];const st0=last?(last.state==='running'?'run':last.jobs.every(j=>j.state==='passed')?'ok':'bad'):'';
    const sel=mode==='ins'?(w.ins&&w.ins.list===l.id):X.sel===l.id;
    return `<div class="xlst ${sel?'on':''}" data-act="${mode==='ins'?'i-list':'x-sel'}" data-v="${l.id}">${ico('list',14)}<span class="grow">${esc(l.name)}</span>${st0?`<i class="xdot ${st0}" title="${st0==='ok'?'Last run passed':st0==='bad'?'Last run had failures':'Running'}"></i>`:''}${mode==='ins'?`<em class="xn">${runsOf(l).length}</em>`:`<button class="iconbtn xmini" data-act="x-lmenu" data-v="${l.id}" title="List actions">${ico('more',14)}</button>`}</div>
     ${mode==='ins'&&sel?runsOf(l).slice(0,12).map(r=>`<div class="xrn ${w.ins.run===r.id?'on':''}" data-act="i-run" data-v="${r.id}"><i class="xdot ${r.state==='running'?'run':r.jobs.every(j=>j.state==='passed')?'ok':'bad'}"></i><span class="grow">${fmtT(r.startedAt)}</span><span class="faint xs">${esc(r.profile||'')}</span></div>`).join(''):''}`};
  const folders=X.folders.map(f=>{const ls=lists.filter(l=>l.folder===f.id);return `<div class="xfld" data-act="x-fold" data-v="${f.id}">${ico(f.open===false?'arrow':'down',12)}<span class="xfi">${ico('folder',15)}</span><span class="grow">${esc(f.name)}</span><em class="xn">${ls.length}</em>${mode==='ins'?'':`<button class="iconbtn xmini" data-act="x-fmenu" data-v="${f.id}" title="Folder actions">${ico('more',14)}</button>`}</div>${f.open===false?'':`<div class="xfk">${ls.map(lrow).join('')||`<div class="faint xs xe">No execution lists</div>`}</div>`}`}).join('');
  const loose=lists.filter(l=>!X.folders.some(f=>f.id===l.folder));
  return `<div class="xth"><b>${mode==='ins'?'Reports':'Execution lists'}</b>${mode==='ins'?'':`<div class="row"><button class="iconbtn" data-act="x-newfolder" title="New folder">${ico('folder',16)}</button><button class="iconbtn" data-act="x-newlist" title="New execution list">${ico('plus',16)}</button></div>`}</div>
   <div class="tsearch"><input class="field" id="xq" placeholder="Search lists" value="${esc(X.q||'')}"></div>
   <div class="xtree">${folders}${loose.map(lrow).join('')}${!X.lists.length?`<div class="xempty faint sm">${mode==='ins'?'Reports appear here after an execution.':'Create a folder, then an execution list.'}</div>`:''}</div>`}
let xBridgeAt=0;
function xProj(w){const ws=Object.entries(st.workspaces||{});return `<select class="field xproj" data-xproj title="Project">${ws.map(([id,x])=>`<option value="${esc(id)}" ${x===w?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`}
function viewExecute(){const w=W();if(!w)return needWs('Execute');initAuthor(w);const X=initExec(w);const L=xList(w);if(Date.now()-xBridgeAt>15000){xBridgeAt=Date.now();const was=bridgeOK;checkBridge().then(()=>{if(bridgeOK!==was&&st.view==='execute')render()}).catch(()=>{})}
  return `<div class="ahead"><div><h1>Execute</h1><div class="chips">${xProj(w)}<span class="chip">${esc(w.appShort)}</span><span class="chip ${bridgeOK?'okc':''}">${ico('live',13)} ${bridgeOK?'Runner ready':'Runner offline'}</span></div></div></div>
   <div class="xwork ${L?'':'nol'}"><aside class="panel xleft">${xTree(w,X)}</aside><section class="xmid">${L?xMid(w,L):xNone(w,X)}</section>${L?`<aside class="panel xright">${xRight(w,L)}</aside>`:''}</div>`}
function xNone(w,X){return `<div class="panel empty big"><div class="em-i">${ico('play',28)}</div><h2>${X.lists.length?'Pick an execution list':'Create your first execution list'}</h2><p class="faint">Group Author test cases into execution lists, check them with a preflight, then run them in any browser, in parallel, on a schedule or from CI.</p><div class="row" style="justify-content:center"><button class="btn" data-act="x-newfolder">${ico('folder',16)} New folder</button><button class="btn pri" data-act="x-newlist">${ico('plus',16)} New execution list</button></div></div>`}
function xMid(w,L){const runs=w.runs.filter(r=>r.list===L.id);const live=runs.find(r=>r.state==='running');const cases=w.author.cases;
  const rowsOf=c=>xRows(w,c);
  return `<div class="panel xhead"><div class="between"><div><div class="faint xs">${esc((initExec(w).folders.find(f=>f.id===L.folder)||{}).name||'')}</div><h2 class="xtitle">${ico('list',18)} ${esc(L.name)}</h2></div>
     <div class="row"><button class="btn" data-act="x-pre" ${live?'disabled':''}>${ico('shield',16)} Start preflight check</button>${live?`<button class="btn bad" data-act="x-stop" data-v="${live.id}">${ico('x',16)} Stop</button>`:`<button class="btn pri" data-act="x-run">${ico('play',16)} Execute</button>`}</div></div>
    <div class="xbar"><label><span class="faint xs">Profile type</span><select class="field" data-xset="profile">${XPROFILES.map(p=>`<option ${L.profile===p?'selected':''}>${p}</option>`).join('')}</select></label>
     <label><span class="faint xs">On failure</span><select class="field" data-xset="onFailure">${XFAIL.map(([k,l])=>`<option value="${k}" ${L.onFailure===k?'selected':''}>${l}</option>`).join('')}</select></label>
     <span class="faint xs xhint">${L.onFailure==='halt'?'Stops the whole run at the first failed test case.':L.onFailure==='rerun'?`Runs a failed test case again, up to ${L.config.retries} time${L.config.retries===1?'':'s'}, before marking it failed.`:'Marks the failure and carries on with the next test case.'}</span>
     <span class="grow"></span><button class="btn" data-act="x-add">${ico('plus',16)} Add test cases</button></div></div>
   ${live?xLive(w,live):''}
   <section class="panel xtable"><div class="xtr xth2"><span>#</span><span>Name</span><span>Risk</span><span>Input value</span><span>On failure</span><span></span></div>
    ${L.cases.length?L.cases.map((it,i)=>{const c=cases.find(x=>x.id===it.id);if(!c)return `<div class="xtr"><span>${i+1}</span><span class="faint">Deleted test case</span><span></span><span></span><span></span><button class="iconbtn" data-act="x-rm" data-v="${i}">${ico('trash',14)}</button></div>`;const rk=xRisk(w,c);const rows=rowsOf(c);const n=caseIssues(w,c);
      return `<div class="xtr"><span class="faint">${i+1}</span><span class="xname">${TC||''}<span>${esc(c.name)}</span>${n?`<span class="twarn" title="${n} incomplete steps">!</span>`:''}</span><span>${rk.score?`<span class="tag r-${rk.pr}">${rk.pr} ${rk.score}</span>`:'<span class="faint xs">–</span>'}</span>
       <span><select class="field sm" data-xcase="input" data-i="${i}"><option value="default">Default data</option>${rows.map((r,k)=>`<option value="${esc(r.id)}" ${it.input===r.id?'selected':''}>${esc(r.kind||'Row '+(k+1))}</option>`).join('')}${rows.length>1?`<option value="all" ${it.input==='all'?'selected':''}>All ${rows.length} rows</option>`:''}</select></span>
       <span><select class="field sm" data-xcase="onFailure" data-i="${i}"><option value="inherit">List setting</option>${XFAIL.map(([k,l])=>`<option value="${k}" ${it.onFailure===k?'selected':''}>${l}</option>`).join('')}</select></span>
       <span class="row nowrap"><button class="iconbtn" data-act="x-up" data-v="${i}" title="Move up">${ico('up',14)}</button><button class="iconbtn" data-act="x-rm" data-v="${i}" title="Remove from list">${ico('trash',14)}</button></span></div>`}).join(''):`<div class="xempty faint">No test cases yet. <a href="#" data-act="x-add">Add test cases</a> from Author.</div>`}</section>
   ${runs.length?`<section class="panel"><div class="between"><h3>Recent runs</h3><button class="btn sm" data-act="x-insights">${ico('flow',14)} Open in Insights</button></div><div class="xruns">${runs.slice(0,6).map(r=>{const S=xSummary(w,r);return `<div class="xrun" data-act="x-openrun" data-v="${r.id}"><i class="xdot ${r.state==='running'?'run':S.fail?'bad':'ok'}"></i><span class="grow"><b>${fmtT(r.startedAt)}</b> <span class="faint xs">${r.kind==='preflight'?'Preflight · ':''}${esc(r.profile||'')} · ${esc((r.config.browsers||[]).join(', '))}</span></span><span class="xs">${S.pass} passed · ${S.fail} failed</span><span class="faint xs">${fmtDur(S.ms)}</span></div>`}).join('')}</div></section>`:''}`}
function xLive(w,r){const done=r.jobs.filter(j=>j.state==='passed'||j.state==='failed'||j.state==='skipped').length;
  return `<section class="panel xlive"><div class="between"><b>${ico('live',16)} ${r.kind==='preflight'?'Preflight running':'Running'} · ${done} of ${r.jobs.length} done</b><span class="faint xs">${esc((r.config.browsers||[]).join(', '))} · ${r.config.parallel} in parallel${r.config.headless?' · headless':''}</span></div>
   <div class="xprog"><b style="width:${r.jobs.length?Math.round(100*done/r.jobs.length):0}%"></b></div>
   ${r.jobs.map(j=>{const s=(j.result&&j.result.steps)||[];const cur=s[s.length-1];return `<div class="xjob"><i class="xdot ${j.state==='running'?'run':j.state==='passed'?'ok':j.state==='failed'?'bad':''}"></i><span class="grow">${esc(j.name)} <span class="faint xs">${esc(j.browser||'')}${j.attempt>1?` · attempt ${j.attempt}`:''}</span></span><span class="faint xs">${j.state==='running'&&cur?esc(cur.label||''):j.state}</span></div>`}).join('')}</section>`}
function xRight(w,L){const X=initExec(w);const tab=X.tab||'config';
  return `<nav class="xtabs">${[['config','cog','Configuration'],['ops','route','Run options'],['audit','book','Audit logs']].map(([k,i,l])=>`<button class="${tab===k?'on':''}" data-act="x-tab" data-v="${k}">${ico(i,14)} ${l}</button>`).join('')}</nav>
   <div class="xpane">${tab==='config'?xConfig(w,L):tab==='ops'?xOps(w,L):xAuditView(w,L)}</div>`}
function xConfig(w,L){const c=L.config;const envs=envList(w);const em=c.email;
  const sec=(t,b,open)=>`<details class="xsec" ${open?'open':''}><summary>${t}</summary><div class="xsb">${b}</div></details>`;
  return sec('Execution target',`<div class="faint xs">Browsers</div><div class="xchips">${XBROWSERS.map(([k,l])=>`<label class="xchk"><input type="checkbox" data-xbr="${k}" ${c.browsers.includes(k)?'checked':''}> ${l}</label>`).join('')}</div>
     <div class="xrow2"><label><span class="faint xs">Parallel tests</span><input class="field" type="number" min="1" max="8" data-xcfg="parallel" value="${c.parallel}"></label>
     <label class="xtog"><input type="checkbox" data-xcfg="headless" ${c.headless?'checked':''}><span>Headless mode</span></label></div>
     <p class="faint xs">Each test case runs in its own browser, up to ${c.parallel} at once. ${c.browsers.length>1?`Every case runs once per browser (${c.browsers.length}).`:''} Chrome and Edge use the browsers installed on this machine; Safari runs on WebKit.</p>`,true)+
   sec('Environment',`<select class="field" data-xcfg="env"><option value="">Current: ${esc((curEnv(w)||{}).name||'none')}</option>${envs.map(e=>`<option value="${e.id}" ${c.env===e.id?'selected':''}>${esc(e.name)} · ${esc(e.url)}</option>`).join('')}</select><p class="faint xs">Passwords stay in memory only and reach the browser workers through their environment, never a file.</p>`,true)+
   sec('Run settings',`<div class="xrow2"><label><span class="faint xs">Screenshots</span><select class="field" data-xcfg="screenshots"><option value="failures" ${c.screenshots==='failures'?'selected':''}>On failure</option><option value="all" ${c.screenshots==='all'?'selected':''}>Every step</option></select></label>
     <label><span class="faint xs">Re-runs on failure</span><input class="field" type="number" min="0" max="3" data-xcfg="retries" value="${c.retries}"></label></div>
     <div class="xrow2"><label><span class="faint xs">Step timeout (s)</span><input class="field" type="number" min="2" max="60" data-xcfg="timeoutSecs" value="${c.timeoutSecs}"></label>
     <label><span class="faint xs">Pause between steps (s)</span><input class="field" type="number" min="0" max="5" step="0.1" data-xcfg="delaySecs" value="${c.delaySecs??0.3}"></label></div>
     <label class="xtog"><input type="checkbox" data-xcfg="verify" ${c.verify?'checked':''}><span>Wait and verify every action</span></label>`,true)+
   sec('Notification',`<label class="xtog"><input type="checkbox" data-xemail="on" ${em.on?'checked':''}><span>Email the report and execution summary</span></label>
     <input class="field" data-xemail="to" placeholder="name@company.com, team@company.com" value="${esc(em.to||'')}">
     <div class="xrow2"><label><span class="faint xs">Send</span><select class="field" data-xemail="when"><option value="always" ${em.when==='always'?'selected':''}>After every run</option><option value="failures" ${em.when==='failures'?'selected':''}>Only when something fails</option></select></label>
     <label class="xtog"><input type="checkbox" data-xemail="pdf" ${em.pdf?'checked':''}><span>Attach the report with screenshots</span></label></div>
     <details class="xsmtp"><summary class="faint xs">Mail server (SMTP)</summary><div class="xrow2"><input class="field" data-xsmtp="host" placeholder="smtp.office365.com" value="${esc((initExec(w).smtp||{}).host||'')}"><input class="field" data-xsmtp="port" placeholder="587" value="${esc((initExec(w).smtp||{}).port||'')}"></div><div class="xrow2"><input class="field" data-xsmtp="user" placeholder="Sender account" value="${esc((initExec(w).smtp||{}).user||'')}"><input class="field" type="password" data-xsmtppw placeholder="Password (memory only)" value="${xSmtpPw?'••••••':''}"></div><p class="faint xs">Without a mail server, Avo Assure opens your mail app with the summary.</p></details>
     <button class="btn sm" data-act="x-email-test">${ico('send',14)} Send the last report now</button>`,em.on)}
function xOps(w,L){const s=L.schedule||{mode:'off'};const F=xCiFiles(w,L);const k=initExec(w).ciTab||'ado';const cur=F[k];
  return `<details class="xsec" open><summary>Scheduler</summary><div class="xsb"><div class="xrow2"><label><span class="faint xs">Repeat</span><select class="field" data-xsch="mode">${[['off','Off'],['once','Once'],['daily','Every day'],['weekdays','Every weekday'],['weekly','Every week']].map(([v,l])=>`<option value="${v}" ${s.mode===v?'selected':''}>${l}</option>`).join('')}</select></label>
     <label><span class="faint xs">Time</span><input class="field" type="time" data-xsch="at" value="${esc(s.at||'09:00')}"></label></div>
     ${s.mode==='once'?`<label><span class="faint xs">Date</span><input class="field" type="date" data-xsch="date" value="${esc(s.date||new Date().toISOString().slice(0,10))}"></label>`:''}
     ${s.mode==='weekly'?`<label><span class="faint xs">Day</span><select class="field" data-xsch="day">${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=>`<option value="${i}" ${+(s.day||1)===i?'selected':''}>${d}</option>`).join('')}</select></label>`:''}
     <p class="faint xs">${s.mode==='off'?'Not scheduled.':s.next?`Next run ${fmtT(s.next)}. Runs while Avo Assure and the live recorder are open; for unattended runs use a CI pipeline below${xCron(s)?` (cron <span class="mono">${xCron(s)}</span>)`:''}.`:'Pick a time in the future.'}${s.last?` Last scheduled run ${fmtT(s.last)}.`:''}</p></div></details>
   <details class="xsec" open><summary>DevOps / CI, Docker and Harness</summary><div class="xsb"><p class="faint xs">Export the list as an execution package and run it anywhere with the same runner. Secrets come from your pipeline’s secret store.</p>
     <div class="xci">${[['ado','Azure DevOps'],['gha','GitHub Actions'],['jenkins','Jenkins'],['gitlab','GitLab'],['docker','Docker'],['compose','Compose'],['harness','Harness'],['package','Package']].map(([v,l])=>`<button class="${k===v?'on':''}" data-act="x-ci" data-v="${v}">${l}</button>`).join('')}</div>
     <div class="between"><span class="mono xs">${esc(cur.name)}</span><span class="row"><button class="btn sm" data-act="x-ci-copy">${ico('copy',14)} Copy</button><button class="btn sm" data-act="x-ci-dl">${ico('dl',14)} Download</button></span></div>
     <pre class="xcode">${esc(cur.text.length>2600?cur.text.slice(0,2600)+'\n…':cur.text)}</pre>
     <button class="btn sm" data-act="x-ci-all">${ico('dl',14)} Download the package and all pipeline files</button>
     <p class="faint xs">Put <span class="mono">recorder-bridge.js</span> and the package in an <span class="mono">avo</span> folder in your repository. Results: <span class="mono">avo-reports/report.html</span> and <span class="mono">junit.xml</span>.</p></div></details>`}
function xAuditView(w,L){const X=initExec(w);const f=X.auditF||'list';const q=(X.auditQ||'').toLowerCase();const rows=X.audit.filter(a=>(f==='all'||a.list===L.name)&&(!q||(a.action+' '+a.detail+' '+a.user).toLowerCase().includes(q)));
  return `<div class="xrow2"><select class="field" data-xaud="f"><option value="list" ${f==='list'?'selected':''}>This list</option><option value="all" ${f==='all'?'selected':''}>All execution lists</option></select><input class="field" data-xaud="q" placeholder="Filter" value="${esc(X.auditQ||'')}"></div>
   <div class="row"><button class="btn sm" data-act="x-aud-csv">${ico('dl',14)} Export CSV</button><button class="btn sm" data-act="x-aud-json">${ico('dl',14)} Export JSON</button><span class="faint xs">${rows.length} entries</span></div>
   <div class="xaud">${rows.slice(0,200).map(a=>`<div class="xau"><div class="between"><b class="xs">${esc(a.action)}</b><span class="faint xs">${fmtT(a.at)}</span></div><div class="xs">${esc(a.detail)}</div><div class="faint xs">${esc(a.user)}${f==='all'&&a.list?' · '+esc(a.list):''}</div></div>`).join('')||'<div class="faint xs">No entries yet.</div>'}</div>`}

/* ---------- modal (preflight, add cases, menus) ---------- */
function xModal(html){let m=document.getElementById('xmodal');if(!m){m=document.createElement('div');m.id='xmodal';document.body.appendChild(m)}m.innerHTML=html?`<div class="xmback" data-act="x-mclose"></div><div class="xmbox panel">${html}</div>`:'';m.style.display=html?'block':'none'}
function xPreModal(w,L,res){const P=L.preflight||{heal:true,impact:true};
  if(!res)return xModal(`<div class="between"><h2>${ico('shield',20)} Preflight check</h2><button class="iconbtn" data-act="x-mclose">${ico('x',18)}</button></div>
    <p class="faint">Run before the final execution. Readiness checks always run.</p>
    <label class="xopt"><input type="checkbox" id="xpImpact" ${P.impact?'checked':''}><span><b>Impact analysis</b><br><span class="faint sm">Finds test cases affected by changed steps, elements, data and healed or removed elements since the last run, and orders them by business risk. Instant, nothing runs.</span></span></label>
    <label class="xopt"><input type="checkbox" id="xpHeal" ${P.heal?'checked':''}><span><b>Self-healing</b><br><span class="faint sm">Runs the list once in a headless browser and repairs locators that changed, by finding each element by its business name. It performs the steps, so use a test environment.</span></span></label>
    <div class="row end"><button class="btn" data-act="x-mclose">Cancel</button><button class="btn pri" data-act="x-pre-go">${ico('play',16)} Start preflight check</button></div>`);
  const rd=res.ready,im=res.impact;const bad=rd.filter(x=>!x.ok&&!x.warn).length;
  xModal(`<div class="between"><h2>${ico('shield',20)} Preflight results</h2><button class="iconbtn" data-act="x-mclose">${ico('x',18)}</button></div>
   <h3>Readiness ${bad?`<span class="tag r-High">${bad} to fix</span>`:'<span class="tag s-passed">Ready</span>'}</h3><div class="xchk2">${rd.map(x=>`<div class="${x.ok?'ok':x.warn?'warn':'bad'}">${ico(x.ok?'check':'alert',15)} ${esc(x.t)}</div>`).join('')}</div>
   ${im?`<h3>Impact analysis</h3><div class="ximp"><div class="xir xih"><span>Test case</span><span>Risk</span><span>Impact</span><span>Why</span><span>Recommendation</span></div>${im.map(x=>`<div class="xir"><span>${esc(x.c.name)}</span><span>${x.rk.score?`<span class="tag r-${x.rk.pr}">${x.rk.score}</span>`:'–'}</span><span><span class="tag r-${x.level}">${x.level}</span></span><span class="xs">${x.reasons.map(esc).join('<br>')||'<span class="faint">No changes</span>'}</span><span class="xs">${x.rec}</span></div>`).join('')}</div>${im.some(x=>x.level!=='Low')?`<button class="btn sm" data-act="x-reorder">${ico('arrow',14)} Run impacted and high-risk cases first</button>`:''}`:''}
   ${res.heal?`<h3>Self-healing</h3><p class="faint sm">${res.heal}</p>`:''}
   <div class="row end"><button class="btn" data-act="x-mclose">Close</button><button class="btn pri" data-act="x-run" ${bad?'title="Fix the readiness items first"':''}>${ico('play',16)} Execute now</button></div>`)}
function xAddModal(w,L){const A=w.author;const have=new Set(L.cases.map(c=>c.id));const byF=f=>A.cases.filter(c=>(c.folder||null)===f);
  const item=c=>`<label class="xpick"><input type="checkbox" data-xpick="${c.id}" ${have.has(c.id)?'checked disabled':''}> ${esc(c.name)} ${caseIssues(w,c)?'<span class="twarn">!</span>':''}</label>`;
  xModal(`<div class="between"><h2>Add test cases</h2><button class="iconbtn" data-act="x-mclose">${ico('x',18)}</button></div><input class="field" id="xpq" placeholder="Search test cases">
   <div class="xpicks">${(A.folders||[]).map(f=>byF(f.id).length?`<div class="faint xs xpf">${ico('folder',13)} ${esc(f.name)}</div>${byF(f.id).map(item).join('')}`:'').join('')}${byF(null).map(item).join('')}${!A.cases.length?'<p class="faint">No test cases in Author yet.</p>':''}</div>
   <div class="row end"><button class="btn" data-act="x-mclose">Cancel</button><button class="btn pri" data-act="x-add-go">${ico('plus',16)} Add selected</button></div>`)}

/* ---------- Insights ---------- */
function initIns(w){if(!w.ins)w.ins={tab:'reports',list:null,run:null,brand:{company:'',title:'Execution report',color:'#673ECC',footer:'Confidential',logo:''},dash:null};if(!w.ins.dash)w.ins.dash={sample:false,widgets:xDefaultWidgets()};return w.ins}
function xSummary(w,r){const jobs=r.jobs||[];const pass=jobs.filter(j=>j.state==='passed').length,fail=jobs.filter(j=>j.state==='failed').length,skip=jobs.filter(j=>j.state==='skipped').length;
  const ms=jobs.reduce((a,j)=>a+((j.result&&j.result.endedAt&&j.result.startedAt)?j.result.endedAt-j.result.startedAt:0),0);
  let tot=0,ok=0;jobs.forEach(j=>{const c=xCase(w,j.caseId);const rk=xRisk(w,c);const wt=rk.score||5;tot+=wt;if(j.state==='passed')ok+=wt});
  const lines=jobs.map(j=>{const f=j.result&&(j.result.steps||[]).find(s=>!s.ok);return `${j.state==='passed'?'PASS':j.state==='failed'?'FAIL':'SKIP'}  ${j.name}${j.browser?` (${j.browser})`:''}${f?` — ${f.label}: ${f.reason}`:''}`});
  return {pass,fail,skip,total:jobs.length,rate:pass+fail?Math.round(100*pass/(pass+fail)):0,conf:tot?Math.round(100*ok/tot):0,ms,lines,healed:r.healed||0}}
/* root cause from the evidence: what failed, what the page showed, what to do */
function xRCA(w,j){const r=j.result||{};const f=(r.steps||[]).find(s=>!s.ok);if(!f&&!r.error)return null;
  if(!f)return {step:'Start',expected:'The browser starts and opens the application',actual:r.error,cause:'Environment',summary:`The run could not start: ${r.error}.`,fixes:['Install the browser with “Start Live Recorder.bat”, or pick another browser in Configuration.','Check the environment URL is reachable from this machine.'],shot:null,facts:{}};
  const reason=f.reason||'';const msg=((f.actual||{}).messages||[]).join(' · ');let cause,summary,fixes;
  if(/isn’t on this page|not found|No such|Couldn’t find/i.test(reason)){const prev=(r.steps||[])[f.i-1];
    cause=msg?'Application error or validation message':'Page or element not reached';
    summary=msg?`The application showed “${msg.slice(0,160)}” and “${f.label}” could not be done. The previous step${prev?` (${prev.label})`:''} probably did not complete as the test expects.`:`“${f.label}” could not find its element. Either the page did not reach the expected screen${prev?` after “${prev.label}”`:''}, or the element was renamed or moved.`;
    fixes=msg?['Read the message on the screenshot: it is usually missing or invalid business data.','Correct the test data for this row, then re-run.','If the message is unexpected, raise it as a defect with this report.']:['Open the screenshot: if the expected screen is showing, record this step again in Author (Manual record) to capture the new element.','If a different screen shows, the previous step did not complete: add a wait or a check after it.','Run the preflight with Self-healing to repair renamed elements automatically.']}
  else if(/Expected “/.test(reason)){cause='Business result differs';summary=`The application did not produce the expected result: ${reason}. This is most likely a defect or a changed business rule, not a test problem.`;fixes=['Confirm the expected value with the process owner.','If the rule changed, update the expected value in Author and the rule in Plan.','Otherwise raise a defect; the report has the evidence.']}
  else if(/nothing changed/i.test(reason)){cause='Action had no effect';summary=`“${f.label}” was clicked three times but the page did not respond. The application may still be loading, the button may be disabled for this user, or a required field is empty.`;fixes=['Check the user has permission for this action.','Make sure required fields before this step have data.','Increase “Pause between steps” in Configuration if the application is slow.']}
  else if(/No data|missing/i.test(reason)){const om=(f.tmpl||'').match(/\{\{([^}]+)\}\}/);cause=om?'Output not available':'Test data missing';summary=om?`“${f.label}” needs the output {{${om[1]}}}, which no earlier test case in this run saved. The case that creates it must run first and pass.`:`“${f.label}” has no value: ${reason}.`;fixes=['Fill the value in the test data table, or set the environment variable.','Make sure the case that saves an output runs earlier in the list.']}
  else if(/timeout|Timeout/i.test(reason)){cause='Slow response';summary=`The application did not respond in time at “${f.label}”.`;fixes=['Increase the step timeout in Configuration.','Check environment performance; repeat to see if it is intermittent.']}
  else{cause='Unexpected error';summary=`“${f.label}” failed: ${reason}.`;fixes=['Open the screenshot and the steps before it.','Re-run this test case; if it passes, mark it as flaky.']}
  return {step:f.label,group:f.group,expected:f.expected||`“${f.label}” completes`,actual:reason+(msg?` · Page says: ${msg}`:''),cause,summary,fixes,shot:f.shot,facts:f.actual||{}}}
function viewInsights(){const w=W();if(!w)return needWs('Insights');initAuthor(w);const X=initExec(w);const I=initIns(w);const tab=I.tab||'reports';
  const head=`<div class="ahead"><div><h1>Insights</h1><div class="chips">${xProj(w)}<span class="chip">${w.runs.filter(r=>r.kind!=='preflight').length} runs</span></div></div><nav class="avt">${[['reports','docs','Reports'],['dashboard','grid','Dashboard'],['brand','pen','Report design']].map(([k,i,l])=>`<button class="${tab===k?'on':''}" data-act="i-tab" data-v="${k}">${ico(i,16)} ${l}</button>`).join('')}</nav></div>`;
  if(tab==='dashboard')return head+xDash(w,I);if(tab==='brand')return head+xBrand(w,I);
  const run=w.runs.find(r=>r.id===I.run)||null;
  return head+`<div class="awork"><aside class="panel xleft">${xTree(w,X,'ins')}</aside><section>${run?xReport(w,run,I):`<div class="panel empty big"><div class="em-i">${ico('docs',28)}</div><h2>${w.runs.length?'Pick a run':'No reports yet'}</h2><p class="faint">${w.runs.length?'Pick an execution list on the left, then one of its runs.':'Run an execution list in Execute; its report appears here with screenshots, root-cause analysis and a business summary.'}</p></div>`}</section></div>`}
function xReport(w,r,I){const S=xSummary(w,r);const fails=r.jobs.filter(j=>j.state==='failed');
  return `<div class="panel xrhead"><div class="between"><div><div class="faint xs">${esc(r.listName)} · ${esc(r.profile||'')}${r.kind==='preflight'?' · Preflight':''}</div><h2>${fmtT(r.startedAt)}</h2><div class="faint xs">${esc(r.env||'')} · ${esc((r.config.browsers||[]).join(', '))}${r.config.headless?' · headless':''} · ${r.config.parallel} in parallel · by ${esc(r.by||'')}</div></div>
    <div class="row"><button class="btn" data-act="i-dl" data-v="business">${ico('docs',16)} Business summary</button><button class="btn" data-act="i-dl" data-v="pdf">${ico('file',16)} PDF with screenshots</button><button class="btn pri" data-act="i-dl" data-v="web">${ico('globe',16)} Web report</button></div></div>
    <div class="xkpis">${[[S.rate+'%','Pass rate',S.fail?'bad':'ok'],[S.conf+'%','Release confidence','acc'],[S.pass,'Passed','ok'],[S.fail,'Failed',S.fail?'bad':''],[fmtDur(S.ms),'Total test time',''],[S.healed,'Locators healed','']].map(([v,l,c])=>`<div class="xkpi ${c}"><b>${v}</b><small>${l}</small></div>`).join('')}</div></div>
   <section class="panel"><h3>Business summary</h3><p>${esc(xBizText(w,r,S))}</p></section>
   ${fails.length?`<section class="panel"><h3>${ico('alert',16)} Root-cause analysis</h3>${fails.map(j=>{const R=xRCA(w,j);if(!R)return '';return `<div class="rca"><div class="between"><b>${esc(j.name)} <span class="faint xs">${esc(j.browser||'')}${j.attempt>1?` · ${j.attempt} attempts`:''}</span></b><span class="tag r-High">${esc(R.cause)}</span></div>
      <div class="rcag"><div><div class="rcak">Failed step</div><div>${esc(R.step)}${R.group?`<div class="faint xs">${esc(R.group)}</div>`:''}</div><div class="rcak">Expected</div><div>${esc(R.expected)}</div><div class="rcak">Actual</div><div class="xbadc">${esc(R.actual)}</div>${R.facts.title?`<div class="rcak">Page</div><div class="xs">${esc(R.facts.title)}<br><span class="faint">${esc(R.facts.url||'')}</span></div>`:''}</div>
      ${R.shot?`<img class="rcashot" src="${R.shot}" alt="Screenshot at the failed step" data-act="i-zoom">`:'<div class="faint xs">No screenshot</div>'}</div>
      <div class="rcai"><b>${ico('spark',14)} Summary</b><p>${esc(R.summary)}</p><b>Suggested fix</b><ul>${R.fixes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><div class="row"><button class="btn sm" data-act="i-open-case" data-v="${j.caseId}">${ico('pen',14)} Open in Author</button><button class="btn sm" data-act="i-rerun" data-v="${r.id}" data-c="${j.caseId}">${ico('play',14)} Re-run this case</button></div></div></div>`}).join('')}</section>`:''}
   <section class="panel"><h3>Results</h3>${r.jobs.map(j=>{const res=j.result||{};const steps=res.steps||[];return `<details class="xres"><summary><i class="xdot ${j.state==='passed'?'ok':j.state==='failed'?'bad':''}"></i><b class="grow">${esc(j.name)}</b><span class="faint xs">${esc(j.browser||'')} · ${steps.length} steps · ${fmtDur(res.endedAt&&res.startedAt?res.endedAt-res.startedAt:0)}</span></summary>
     <div class="xsteps">${steps.map(s=>`<div class="xst ${s.ok?(s.skipped?'skip':'ok'):'bad'}"><span class="mono xs">${s.i+1}</span><span class="grow">${esc(s.label)}${s.value?` <span class="ochip">${esc(s.value)}</span>`:''}${s.healed?' <span class="tag">healed</span>':''}${!s.ok?`<div class="xbadc xs">${esc(s.reason)}</div>`:''}</span><span class="faint xs">${s.skipped?'skipped':fmtDur(s.ms)}</span>${s.shot?`<img class="xthumb" src="${s.shot}" alt="Step ${s.i+1} screenshot" data-act="i-zoom">`:''}</div>`).join('')}${res.finalShot?`<div class="xst ok"><span class="mono xs">✓</span><span class="grow faint xs">Final screen</span><img class="xthumb" src="${res.finalShot}" alt="Final screen" data-act="i-zoom"></div>`:''}</div></details>`}).join('')}</section>`}
function xBizText(w,r,S){const failed=r.jobs.filter(j=>j.state==='failed');const crit=failed.map(j=>({j,rk:xRisk(w,xCase(w,j.caseId))})).filter(x=>x.rk.pr==='Critical'||x.rk.pr==='High');
  return `${r.listName} (${r.profile}) ran ${S.total} test case${S.total===1?'':'s'} on ${(r.config.browsers||[]).join(', ')} in ${r.env||'the selected environment'}: ${S.pass} passed and ${S.fail} failed${S.skip?`, ${S.skip} skipped`:''}. Weighted by business risk, ${S.conf}% of the tested business risk is proven to work. ${S.fail?`${crit.length?`${crit.length} failure${crit.length>1?'s affect':' affects'} high or critical business risk (${crit.map(x=>x.j.name).join('; ')}), which should block release until resolved. `:'The failures are on lower-risk tests. '}See the root-cause analysis for evidence and fixes.`:'No failures: the tested processes behave as expected.'}${S.healed?` ${S.healed} element locator${S.healed>1?'s were':' was'} repaired automatically.`:''}`}
function xReportHTML(w,r,o){const I=initIns(w);const B=I.brand;const S=xSummary(w,r);const col=/^#[0-9a-f]{6}$/i.test(B.color||'')?B.color:'#673ECC';
  const rcas=r.jobs.filter(j=>j.state==='failed').map(j=>({j,R:xRCA(w,j)})).filter(x=>x.R);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(B.title||'Execution report')} – ${esc(r.listName)}</title><style>
  body{font-family:Segoe UI,Arial,sans-serif;color:#141B3D;margin:0}.wrap{max-width:1000px;margin:0 auto;padding:36px}
  .cover{background:${col};color:#fff;padding:36px;border-radius:14px}.cover h1{margin:6px 0 4px;font-size:30px}.cover img{max-height:56px;background:#fff;border-radius:8px;padding:6px}
  .k{display:flex;gap:12px;margin:20px 0}.k div{flex:1;border:1px solid #E4E4F0;border-radius:10px;padding:12px}.k b{font-size:24px;display:block}
  h2{color:${col};margin-top:28px}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #E4E4F0;padding:8px;text-align:left;vertical-align:top;font-size:14px}
  .p{color:#2F6E35;font-weight:600}.f{color:#B42318;font-weight:600}.rca{border:1px solid #E4E4F0;border-left:4px solid #B42318;border-radius:10px;padding:14px;margin:12px 0;page-break-inside:avoid}
  img.s{max-width:100%;border:1px solid #ddd;border-radius:6px;margin-top:8px}.foot{color:#757A99;font-size:12px;margin-top:30px;border-top:1px solid #E4E4F0;padding-top:10px}
  @media print{.wrap{padding:0}.cover{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="wrap">
  <div class="cover">${B.logo?`<img src="${B.logo}" alt="logo"><br>`:''}<div>${esc(B.company||w.name)}</div><h1>${esc(B.title||'Execution report')}</h1><div>${esc(r.listName)} · ${esc(r.profile||'')} · ${fmtT(r.startedAt)}</div></div>
  <div class="k"><div><b>${S.rate}%</b>Pass rate</div><div><b>${S.conf}%</b>Release confidence</div><div><b>${S.pass}</b>Passed</div><div><b>${S.fail}</b>Failed</div><div><b>${fmtDur(S.ms)}</b>Test time</div></div>
  <h2>Business summary</h2><p>${esc(xBizText(w,r,S))}</p>
  <p style="color:#757A99;font-size:13px">Environment: ${esc(r.env||'')} · Browsers: ${esc((r.config.browsers||[]).join(', '))} · Executed by ${esc(r.by||'')}</p>
  ${rcas.length?`<h2>Root-cause analysis</h2>${rcas.map(({j,R})=>`<div class="rca"><b>${esc(j.name)}</b> (${esc(j.browser||'')}) — ${esc(R.cause)}<table><tr><th style="width:140px">Failed step</th><td>${esc(R.step)}</td></tr><tr><th>Expected</th><td>${esc(R.expected)}</td></tr><tr><th>Actual</th><td class="f">${esc(R.actual)}</td></tr><tr><th>Summary</th><td>${esc(R.summary)}</td></tr><tr><th>Suggested fix</th><td>${R.fixes.map(esc).join('<br>')}</td></tr></table>${o.shots&&R.shot?`<img class="s" src="${R.shot}" alt="screenshot">`:''}</div>`).join('')}`:''}
  <h2>Results</h2><table><tr><th>Test case</th><th>Browser</th><th>Result</th><th>Steps</th><th>Time</th></tr>${r.jobs.map(j=>{const res=j.result||{};return `<tr><td>${esc(j.name)}</td><td>${esc(j.browser||'')}</td><td class="${j.state==='passed'?'p':'f'}">${j.state}</td><td>${(res.steps||[]).length}</td><td>${fmtDur(res.endedAt&&res.startedAt?res.endedAt-res.startedAt:0)}</td></tr>`}).join('')}</table>
  ${o.business?'':r.jobs.map(j=>{const res=j.result||{};return `<h2>${esc(j.name)} <small style="color:#757A99">${esc(j.browser||'')}</small></h2><table>${(res.steps||[]).map(s=>`<tr><td style="width:36px">${s.i+1}</td><td>${esc(s.label)}${s.value?` = <b>${esc(s.value)}</b>`:''}${!s.ok?`<br><span class="f">${esc(s.reason)}</span>`:''}${o.shots&&s.shot?`<br><img class="s" src="${s.shot}" alt="step ${s.i+1}">`:''}</td><td class="${s.ok?'p':'f'}">${s.skipped?'skipped':s.ok?'passed':'failed'}</td><td>${fmtDur(s.ms)}</td></tr>`).join('')}</table>${o.shots&&res.finalShot?`<img class="s" src="${res.finalShot}" alt="final screen">`:''}`}).join('')}
  <div class="foot">${esc(B.footer||'')} · Generated by Avo Assure on ${new Date().toLocaleString()}</div></div></body></html>`}
function xOpenPrint(html){const wdw=window.open('','_blank');if(!wdw){toast('Allow pop-ups to open the PDF view');return}wdw.document.open();wdw.document.write(html.replace('</body>','<script>setTimeout(()=>print(),600)<\/script></body>'));wdw.document.close()}
function xBrand(w,I){const B=I.brand;const last=w.runs.find(r=>r.kind!=='preflight'&&r.state==='done');
  return `<div class="g2p"><section class="panel"><h2>Report design</h2><p class="faint sm">Applied to the web report, PDFs and email summaries.</p>
    <label><span class="faint xs">Company name</span><input class="field" data-ibrand="company" value="${esc(B.company||'')}" placeholder="${esc(w.name)}"></label>
    <label><span class="faint xs">Report title</span><input class="field" data-ibrand="title" value="${esc(B.title||'')}"></label>
    <div class="xrow2"><label><span class="faint xs">Brand colour</span><input class="field" type="color" data-ibrand="color" value="${esc(B.color||'#673ECC')}"></label><label><span class="faint xs">Footer</span><input class="field" data-ibrand="footer" value="${esc(B.footer||'')}"></label></div>
    <label><span class="faint xs">Logo (PNG, JPG or SVG, under 300 KB)</span><input class="field" type="file" accept="image/*" id="ilogo"></label>${B.logo?`<div class="row"><img src="${B.logo}" alt="logo" style="max-height:48px"><button class="btn sm" data-act="i-logo-rm">${ico('trash',14)} Remove logo</button></div>`:''}</section>
   <section class="panel"><h2>Preview</h2>${last?`<div class="ibprev" style="--bc:${esc(B.color||'#673ECC')}"><div class="ibcov">${B.logo?`<img src="${B.logo}" alt="logo">`:''}<div class="xs">${esc(B.company||w.name)}</div><b>${esc(B.title||'Execution report')}</b><div class="xs">${esc(last.listName)} · ${fmtT(last.startedAt)}</div></div><div class="faint xs" style="padding:10px">${esc(B.footer||'')}</div></div><button class="btn" data-act="i-brand-prev" data-v="${last.id}">${ico('globe',16)} Open the full report</button>`:'<p class="faint">Run an execution list to preview a report.</p>'}</section></div>`}

/* ---------- Dashboard (customisable widgets) ---------- */
function xDefaultWidgets(){return [{id:xid(),t:'ring',m:'conf',title:'Release confidence'},{id:xid(),t:'trend',m:'rate',title:'Pass rate trend'},{id:xid(),t:'ring',m:'rate',title:'Pass rate'},{id:xid(),t:'today',title:'Recent executions'},{id:xid(),t:'bars',m:'runs',title:'Runs: passed and failed'},{id:xid(),t:'gauge',m:'exposure',title:'Risk exposure'},{id:xid(),t:'deltas',title:'Change since last run'},{id:xid(),t:'calendar',title:'Execution calendar'},{id:xid(),t:'bars',m:'browser',title:'Pass rate by browser'},{id:xid(),t:'top',m:'failing',title:'Most failing tests'},{id:xid(),t:'bars',m:'cause',title:'Failures by cause'},{id:xid(),t:'top',m:'slow',title:'Slowest test cases'},{id:xid(),t:'trend',m:'conf',title:'Release confidence over time'},{id:xid(),t:'top',m:'flaky',title:'Flaky tests'},{id:xid(),t:'ring',m:'heal',title:'Self-healing'}]}
const XSUGGEST=['Show pass rate by browser','Add a gauge for risk exposure','Show the slowest test cases','Track release confidence over time','Show flaky tests','Show healed locators','Add execution calendar','Show failures by cause'];
function xParseWidget(p){const s=p.toLowerCase();const title=p.replace(/^(show|add|track|display|create)\s+(me\s+)?(a\s+|an\s+|the\s+)?/i,'').replace(/^./,c=>c.toUpperCase());
  if(/browser/.test(s))return {t:'bars',m:'browser',title};if(/calendar|heat ?map|per day/.test(s))return {t:'calendar',title};if(/slow|duration|time/.test(s)&&!/over time/.test(s))return {t:'top',m:'slow',title};
  if(/flaky|unstable/.test(s))return {t:'top',m:'flaky',title};if(/heal/.test(s))return {t:'ring',m:'heal',title};if(/cause|rca|reason/.test(s))return {t:'bars',m:'cause',title};
  if(/exposure|gauge|risk/.test(s)&&!/confidence/.test(s))return {t:'gauge',m:'exposure',title};if(/confidence/.test(s))return /time|trend|over/.test(s)?{t:'trend',m:'conf',title}:{t:'ring',m:'conf',title};
  if(/pass/.test(s))return /time|trend|over/.test(s)?{t:'trend',m:'rate',title}:{t:'ring',m:'rate',title};if(/fail/.test(s))return {t:'top',m:'failing',title};if(/recent|today|latest/.test(s))return {t:'today',title};if(/change|delta|compare/.test(s))return {t:'deltas',title};
  if(/run|execution/.test(s))return {t:'bars',m:'runs',title};return null}
function xSampleRuns(){const names=['Create sales order','Confirm sales order','Invoice customer','Sign in','Create purchase order','Approve purchase order','Post vendor invoice'];const out=[];const now0=Date.now();
  for(let k=13;k>=0;k--){const t=new Date(now0-k*86400000-3600000*(k%5));const jobs=names.map((n,i)=>{const fail=((i*7+k*3)%11)===0||((i+k)%9===0&&k>4);const br=['chromium','msedge','firefox'][(i+k)%3];const ms=40000+((i*13+k*7)%20)*3000;return {id:'S'+i,caseId:'S'+i,name:n,browser:br,state:fail?'failed':'passed',result:{startedAt:0,endedAt:ms,steps:[{i:0,ok:!fail,label:fail?['Click “New”','Enter Customer account','Verify status'][(i+k)%3]:'',reason:fail?['“New” isn’t on this page yet','Clicked “OK” 3 times but nothing changed on the page','Expected “Confirmed”, found “Open order”'][(i+k)%3]:'',healed:(i+k)%10===0}]}}});out.unshift({id:'sample'+k,listName:'Order to cash regression',profile:'Regression',startedAt:t.toISOString(),state:'done',config:{browsers:['chromium']},jobs,healed:(k%4===0)?1:0,sample:true,kind:'run'})}return out}
function xMetrics(w,runs){const done=runs.filter(r=>r.state==='done'&&r.kind!=='preflight');const S=done.map(r=>({r,s:xSummary(w,r)}));return {done:S,S,last:S[0],prev:S[1]}}
function xRing(v,col,size,label,sub){const r=size/2-10,C=2*Math.PI*r,o=C*(1-Math.min(100,Math.max(0,v))/100);return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-label="${esc(label)} ${v}%"><circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="#232733" stroke-width="12" fill="none"/><circle cx="${size/2}" cy="${size/2}" r="${r}" stroke="${col}" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${o}" transform="rotate(-90 ${size/2} ${size/2})"/></svg><div class="dring-v"><b>${v}<small>%</small></b><span>${esc(sub||label)}</span></div>`}
function xWidget(w,W0,M,runs){const col={conf:'#2E9CFF',rate:'#16E07A',heal:'#7C8DB5'}[W0.m]||'#2E9CFF';let body='';const last=M.last,prev=M.prev;
  if(!M.done.length&&W0.t!=='calendar')body=`<div class="dempty">No runs yet</div>`;
  else if(W0.t==='ring'){const v=W0.m==='conf'?last.s.conf:W0.m==='rate'?last.s.rate:Math.round(100*M.done.filter(x=>x.r.healed).length/Math.max(1,M.done.length));body=`<div class="dring">${xRing(v,col,190,W0.title,W0.m==='heal'?'runs with healing':W0.m==='conf'?'risk proven':'last run')}</div>`}
  else if(W0.t==='trend'){const pts=M.S.slice(0,14).reverse().map(x=>W0.m==='conf'?x.s.conf:x.s.rate);const n=pts.length;const lo=Math.max(0,Math.floor((Math.min(...pts,100)-10)/10)*10);const X=i=>20+i*(360/Math.max(1,n-1)),Y=v=>150-(v-lo)/(100-lo||1)*130;
    body=`<svg class="dsvg" viewBox="0 0 400 175" aria-label="${esc(W0.title)}"><g stroke="#2A2F3D">${[lo,lo+(100-lo)/4,lo+(100-lo)/2,lo+3*(100-lo)/4,100].map(v=>`<line x1="20" x2="380" y1="${Y(v)}" y2="${Y(v)}"/>`).join('')}</g><polyline fill="none" stroke="#2E9CFF" stroke-width="3" points="${pts.map((v,i)=>`${X(i)},${Y(v)}`).join(' ')}"/>${pts.map((v,i)=>`<circle cx="${X(i)}" cy="${Y(v)}" r="5" fill="#0E1116" stroke="#2E9CFF" stroke-width="2.5"/>`).join('')}</svg><div class="dlabs">${pts.length?`<span>${pts[pts.length-1]}% latest</span><span>${Math.round(pts.reduce((a,b)=>a+b,0)/pts.length)}% average</span>`:''}</div>`}
  else if(W0.t==='bars'){let items=[];if(W0.m==='browser'){const m={};M.done.slice(0,10).forEach(x=>x.r.jobs.forEach(j=>{const b=j.browser||'chromium';m[b]=m[b]||{p:0,f:0};j.state==='passed'?m[b].p++:j.state==='failed'&&m[b].f++}));items=Object.entries(m).map(([k,v])=>[k,v.p,v.f])}
    else if(W0.m==='cause'){const m={};M.done.slice(0,10).forEach(x=>x.r.jobs.filter(j=>j.state==='failed').forEach(j=>{const R=xRCA(w,j);const k=R?R.cause:'Other';m[k]=(m[k]||0)+1}));items=Object.entries(m).map(([k,v])=>[k,0,v])}
    else items=M.S.slice(0,8).reverse().map(x=>{const d=new Date(x.r.startedAt);return [`${d.getDate()}/${d.getMonth()+1}`,x.s.pass,x.s.fail]});
    const mx=Math.max(1,...items.map(i=>i[1]+i[2]));body=`<div class="dbars">${items.map(([l,p,f])=>`<div class="dbar"><div class="dstack"><i class="f" style="height:${Math.round(100*f/mx)}%"></i><i class="p" style="height:${Math.round(100*p/mx)}%"></i></div><em>${p+f}</em><span>${esc(String(l))}</span></div>`).join('')||'<div class="dempty">No failures</div>'}</div><div class="dleg"><span><i class="p"></i>Passed</span><span><i class="f"></i>Failed</span></div>`}
  else if(W0.t==='gauge'){const fj=last.r.jobs.filter(j=>j.state==='failed');const v=fj.length?Math.round(fj.reduce((a,j)=>a+(xRisk(w,xCase(w,j.caseId)).score||8),0)/fj.length*10)/10:0;const pct=Math.min(1,v/25);const ang=Math.PI*(1-pct);const cx=150,cy=150,R=110;
    body=`<svg class="dsvg" viewBox="0 0 300 180" aria-label="Risk exposure ${v} of 25"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#16E07A"/><stop offset=".55" stop-color="#F5C542"/><stop offset="1" stop-color="#FF8A3D"/></linearGradient></defs><path d="M40 150 A110 110 0 0 1 260 150" stroke="url(#gg)" stroke-width="14" fill="none" stroke-linecap="round"/><line x1="${cx}" y1="${cy}" x2="${cx+R*Math.cos(ang)*0.82}" y2="${cy-R*Math.sin(ang)*0.82}" stroke="#E8EAF0" stroke-width="4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="7" fill="#E8EAF0"/></svg><div class="dgv"><b>${v}</b><span class="${v>=12?'hi':v>=6?'me':'lo'}">${v>=20?'CRITICAL':v>=12?'HIGH':v>=6?'MEDIUM':v>0?'LOW':'NONE'}</span><small>average risk score of failed tests (0–25)</small></div>`}
  else if(W0.t==='today'){body=`<div class="dlist">${M.done.slice(0,4).map(x=>`<div class="dact"><span class="dshchip ${x.s.fail?'bad':'ok'}">${x.s.rate}%</span><b>${esc(x.r.listName)}</b><span>${fmtT(x.r.startedAt)}<br>${x.s.pass}/${x.s.total} passed</span></div>`).join('')}</div>`}
  else if(W0.t==='deltas'){if(!prev)body='<div class="dempty">Needs two runs</div>';else{const rows=[['Pass rate',last.s.rate,prev.s.rate,'%'],['Release confidence',last.s.conf,prev.s.conf,'%'],['Failed tests',last.s.fail,prev.s.fail,''],['Test time',Math.round(last.s.ms/1000),Math.round(prev.s.ms/1000),'s']];
    body=rows.map(([l,a,b,u])=>{const d=a-b;const good=l==='Failed tests'||l==='Test time'?d<=0:d>=0;return `<div class="ddelta"><div class="between"><span>${l.toUpperCase()}</span><b class="${good?'up':'down'}">${d>0?'+':''}${d}${u}</b></div><div class="dtrack"><i class="${good?'up':'down'}" style="width:${Math.min(50,Math.abs(d)/(Math.max(1,Math.abs(b))||1)*50)}%;${d>=0?'left:50%':'right:50%'}"></i><em></em></div></div>`}).join('')}}
  else if(W0.t==='calendar'){const now0=new Date();const y=now0.getFullYear(),mo=now0.getMonth();const first=new Date(y,mo,1);const days=new Date(y,mo+1,0).getDate();const off=(first.getDay()+6)%7;const by={};M.done.forEach(x=>{const d=new Date(x.r.startedAt);if(d.getMonth()===mo&&d.getFullYear()===y){const k=d.getDate();by[k]=by[k]||{p:0,f:0};by[k].p+=x.s.pass;by[k].f+=x.s.fail}});
    body=`<div class="dcal">${['MON','TUE','WED','THU','FRI','SAT','SUN'].map(d=>`<span class="dh">${d}</span>`).join('')}${Array(off).fill('<span></span>').join('')}${Array.from({length:days},(_,i)=>{const k=i+1,v=by[k];return `<span class="dd ${v?(v.f?'bad':'ok'):''} ${k===now0.getDate()?'today':''}" title="${v?`${v.p} passed, ${v.f} failed`:'No runs'}">${k}</span>`}).join('')}</div><div class="dleg"><span><i class="p"></i>All passed</span><span><i class="f"></i>Had failures</span></div>`}
  else if(W0.t==='top'){const m={};M.done.slice(0,14).forEach(x=>x.r.jobs.forEach(j=>{m[j.name]=m[j.name]||{f:0,p:0,ms:0,n:0};j.state==='failed'?m[j.name].f++:m[j.name].p++;m[j.name].ms+=(j.result&&j.result.endedAt?j.result.endedAt-j.result.startedAt:0);m[j.name].n++}));
    let rows=Object.entries(m);if(W0.m==='slow')rows=rows.map(([k,v])=>[k,Math.round(v.ms/v.n/1000)+'s',v.ms/v.n]);else if(W0.m==='flaky')rows=rows.filter(([k,v])=>v.f&&v.p).map(([k,v])=>[k,`${v.f}/${v.n} failed`,Math.min(v.f,v.p)]);else rows=rows.filter(([k,v])=>v.f).map(([k,v])=>[k,`${v.f} fail${v.f>1?'s':''}`,v.f]);
    rows.sort((a,b)=>b[2]-a[2]);body=`<div class="dlist">${rows.slice(0,5).map(([k,l])=>`<div class="dtop"><span class="grow">${esc(k)}</span><b>${esc(l)}</b></div>`).join('')||'<div class="dempty">Nothing to show</div>'}</div>`}
  return `<div class="dw dw-${W0.t}" draggable="true" data-dw="${W0.id}"><div class="dwh"><span>${esc(W0.title.toUpperCase())}</span><span class="dwa"><button data-act="d-left" data-v="${W0.id}" title="Move earlier">‹</button><button data-act="d-right" data-v="${W0.id}" title="Move later">›</button><button data-act="d-rm" data-v="${W0.id}" title="Remove widget">×</button></span></div>${body}</div>`}
function xDash(w,I){const D=I.dash;const real=w.runs.filter(r=>r.kind!=='preflight');if(D.sampleSet!==true)D.sample=!real.length;const runs=D.sample?xSampleRuns():real;const M=xMetrics(w,runs);
  return `<div class="dash"><div class="dtop2"><div class="dprompt">${ico('spark',18)}<input id="dprompt" placeholder="Describe a widget, e.g. “show pass rate by browser”"><button class="dbtn" data-act="d-add">Add widget</button></div>
    <label class="dsw"><input type="checkbox" data-act="d-sample" ${D.sample?'checked':''}> Sample data</label><button class="dbtn ghost" data-act="d-reset">Reset layout</button></div>
   <div class="dsug">${XSUGGEST.map(s=>`<button data-act="d-sug" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
   ${D.sample?'<div class="dnote">Showing sample data for a demo. Turn off “Sample data” to see your own runs.</div>':!real.length?'<div class="dnote">No runs yet: run an execution list, or turn on “Sample data” to preview the dashboard.</div>':''}
   <div class="dshgrid">${D.widgets.map(x=>xWidget(w,x,M,runs)).join('')}</div></div>`}

/* ---------- events ---------- */
function xAfter(){save();render()}
document.addEventListener('click',async e=>{const a=e.target.closest('[data-act]');if(!a||!st||!st.session)return;const act=a.dataset.act;if(!/^(x|i|d)-/.test(act))return;const w=W();if(!w)return;const X=initExec(w);const L=xList(w);const v=a.dataset.v;
  if(['x-mclose'].includes(act)){xModal('');return}
  switch(act){
   case 'x-newfolder':X.edit={kind:'nf'};X.menu=null;break;
   case 'x-newlist':{const fid=v&&X.folders.some(f=>f.id===v)?v:((X.folders.find(f=>f.id===(L&&L.folder))||X.folders[0]||{}).id||null);const f=X.folders.find(x=>x.id===fid);if(f)f.open=true;X.edit={kind:'nl',folder:fid};X.menu=null;break}
   case 'x-fold':{if(e.target.closest('.xmini,.xmenu,.xinl'))return;const f=X.folders.find(x=>x.id===v);if(f)f.open=f.open===false;break}
   case 'x-sel':{if(e.target.closest('.xmini,.xmenu,.xinl'))return;X.sel=v;X.menu=null;break}
   case 'x-fmenu':case 'x-lmenu':{e.stopPropagation();const k=act==='x-fmenu'?'f':'l';X.menu=X.menu&&X.menu.id===v?null:{kind:k,id:v};break}
   case 'x-m-rename':{const m=X.menu;if(!m)return;X.edit={kind:m.kind==='f'?'rf':'rl',id:m.id};X.menu=null;break}
   case 'x-m-copy':{const l=X.lists.find(x=>x.id===(X.menu||{}).id);if(!l)return;const d=JSON.parse(JSON.stringify(l));d.id='X'+xid();d.name=l.name+' (copy)';d.hashes={};X.lists.push(d);X.sel=d.id;X.menu=null;xAudit(w,'Execution list copied',d.name,d);break}
   case 'x-m-move':{const l=X.lists.find(x=>x.id===(X.menu||{}).id);if(!l)return;const f=X.folders.find(x=>x.id===a.dataset.f);l.folder=f?f.id:null;if(f)f.open=true;X.menu=null;xAudit(w,'Execution list moved',`${l.name} → ${f?f.name:'no folder'}`,l);break}
   case 'x-m-new':{const f=X.folders.find(x=>x.id===(X.menu||{}).id);if(!f)return;f.open=true;X.edit={kind:'nl',folder:f.id};X.menu=null;break}
   case 'x-m-del':{if(!X.menu)return;X.menu.confirm=true;break}
   case 'x-m-del2':{const m=X.menu;if(!m)return;if(m.kind==='l'&&!isOwner(w)){toast('Only an owner can delete');X.menu=null;break}
     if(m.kind==='f'){const f=X.folders.find(x=>x.id===m.id);X.lists.forEach(l=>{if(l.folder===m.id)l.folder=null});X.folders=X.folders.filter(x=>x.id!==m.id);xAudit(w,'Folder deleted',f?f.name:'')}
     else{const l=X.lists.find(x=>x.id===m.id);X.lists=X.lists.filter(x=>x.id!==m.id);if(X.sel===m.id)X.sel=null;xAudit(w,'Execution list deleted',l?l.name:'')}X.menu=null;break}
   case 'x-m-close':X.menu=null;break;
   case 'x-edit-ok':{const inp=document.querySelector('.xinl input');xCommitEdit(w,inp?inp.value:'');return}
   case 'x-edit-cancel':X.edit=null;break;
   case 'x-tab':X.tab=v;break;
   case 'x-add':e.preventDefault();xAddModal(w,L);return;
   case 'x-add-go':{const ids=[...document.querySelectorAll('[data-xpick]:checked:not(:disabled)')].map(x=>x.dataset.xpick);ids.forEach(id=>L.cases.push({id,input:'default',onFailure:'inherit'}));xModal('');if(ids.length)xAudit(w,'Test cases added',`${ids.length} added to ${L.name}`,L);break}
   case 'x-rm':{const it=L.cases.splice(+v,1)[0];const c=it&&xCase(w,it.id);xAudit(w,'Test case removed',`${c?c.name:'deleted case'} from ${L.name}`,L);break}
   case 'x-up':{const i=+v;if(i>0){const t=L.cases[i];L.cases[i]=L.cases[i-1];L.cases[i-1]=t}break}
   case 'x-pre':xPreModal(w,L);return;
   case 'x-pre-go':{L.preflight={impact:document.getElementById('xpImpact').checked,heal:document.getElementById('xpHeal').checked};await checkBridge();const res={ready:xReadiness(w,L),impact:L.preflight.impact?xImpact(w,L):null};
     xAudit(w,'Preflight',`${L.name}: ${[L.preflight.impact?'impact analysis':'',L.preflight.heal?'self-healing':''].filter(Boolean).join(' and ')||'readiness only'}`,L);
     const rec={id:'P'+xid(),list:L.id,listName:L.name,at:isoNow(),by:who(),ready:res.ready.map(x=>({ok:x.ok,warn:!!x.warn,t:x.t})),impact:res.impact?res.impact.map(x=>({name:x.c.name,caseId:x.c.id,score:x.rk.score,pr:x.rk.pr,level:x.level,reasons:x.reasons,rec:x.rec})):null,heal:!!L.preflight.heal,runId:null};X.preflights=[rec].concat(X.preflights||[]).slice(0,40);
     if(L.preflight.heal){res.heal='Self-healing is running headless now. Repaired locators are saved to the Repository and listed in this list’s audit log; the run appears under Recent runs as a preflight.';xPreModal(w,L,res);save();await xExecute(w,L,{heal:true});if(w.runs[0]&&w.runs[0].kind==='preflight'){rec.runId=w.runs[0].id;save()}return}
     xPreModal(w,L,res);save();return}
   case 'x-reorder':{const im=xImpact(w,L);const order=im.map(x=>x.c.id);L.cases.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));xAudit(w,'Order changed','Impacted and high-risk test cases first',L);xModal('');break}
   case 'x-run':xModal('');await xExecute(w,L);return;
   case 'x-stop':{const r=w.runs.find(x=>x.id===v);if(r)await xStop(w,r);return}
   case 'x-insights':{const I=initIns(w);I.tab='reports';I.list=L.id;I.run=(w.runs.find(r=>r.list===L.id)||{}).id||null;st.view='insights';break}
   case 'x-openrun':{const I=initIns(w);I.tab='reports';I.list=L.id;I.run=v;st.view='insights';break}
   case 'x-ci':X.ciTab=v;break;
   case 'x-ci-copy':{const f=xCiFiles(w,L)[X.ciTab||'ado'];try{await navigator.clipboard.writeText(f.text);toast('Copied '+f.name)}catch(err){toast('Copy failed: select the text instead')}return}
   case 'x-ci-dl':{const f=xCiFiles(w,L)[X.ciTab||'ado'];xDownload(f.name,f.text);xAudit(w,'Pipeline exported',f.name,L);return}
   case 'x-ci-all':{const F=xCiFiles(w,L);Object.values(F).forEach((f,i)=>setTimeout(()=>xDownload(f.name,f.text),i*250));xAudit(w,'Pipeline exported','Package and all pipeline files',L);return}
   case 'x-email-test':{const r=w.runs.find(x=>x.list===L.id&&x.state==='done');if(!r){toast('Run the list first');return}await xEmail(w,r,L);break}
   case 'x-aud-csv':{const rows=X.audit.filter(a=>(X.auditF||'list')==='all'||a.list===L.name);const q=s=>`"${String(s||'').replace(/"/g,'""')}"`;xDownload(`audit-${xSlug(L.name)}.csv`,'Time,User,List,Action,Detail\n'+rows.map(a=>[a.at,a.user,a.list,a.action,a.detail].map(q).join(',')).join('\n'),'text/csv');return}
   case 'x-aud-json':{const rows=X.audit.filter(a=>(X.auditF||'list')==='all'||a.list===L.name);xDownload(`audit-${xSlug(L.name)}.json`,JSON.stringify(rows,null,2),'application/json');return}
   /* insights */
   case 'i-tab':initIns(w).tab=v;break;
   case 'i-list':{const I=initIns(w);I.list=I.list===v?null:v;I.run=(w.runs.find(r=>r.list===v)||{}).id||null;break}
   case 'i-run':initIns(w).run=v;break;
   case 'i-dl':{const r=w.runs.find(x=>x.id===initIns(w).run);if(!r)return;const n=xSlug(r.listName)+'-'+r.startedAt.slice(0,16).replace(/[:T]/g,'-');
     if(v==='web'){xDownload(n+'.html',xReportHTML(w,r,{business:false,shots:true}),'text/html')}else if(v==='pdf'){xOpenPrint(xReportHTML(w,r,{business:false,shots:true}))}else xOpenPrint(xReportHTML(w,r,{business:true,shots:false}));xAudit(w,'Report exported',`${r.listName}: ${v==='web'?'web report':v==='pdf'?'PDF with screenshots':'business summary'}`,X.lists.find(l=>l.id===r.list));return}
   case 'i-zoom':{xModal(`<div class="between"><b>Screenshot</b><button class="iconbtn" data-act="x-mclose">${ico('x',18)}</button></div><img src="${a.getAttribute('src')}" alt="${esc(a.getAttribute('alt')||'')}" style="max-width:100%;border-radius:8px">`);return}
   case 'i-open-case':{const A=w.author;if(A.cases.some(c=>c.id===v)){A.selected=v;A.tab='cases';st.view='author'}break}
   case 'i-rerun':{const r=w.runs.find(x=>x.id===v);const l=r&&X.lists.find(x=>x.id===r.list);if(!l)return;const tmp={...l,cases:l.cases.filter(c=>c.id===a.dataset.c)};await xExecute(w,tmp);return}
   case 'i-logo-rm':initIns(w).brand.logo='';break;
   case 'i-brand-prev':{const r=w.runs.find(x=>x.id===v);if(r){const wdw=window.open('','_blank');if(wdw){wdw.document.write(xReportHTML(w,r,{business:false,shots:true}));wdw.document.close()}}return}
   /* dashboard */
   case 'd-add':case 'd-sug':{const p=act==='d-sug'?v:(document.getElementById('dprompt')||{}).value||'';const spec=xParseWidget(p);if(!spec){toast('Try: pass rate, confidence, browser, failures, slowest, flaky, healed, calendar, risk exposure');return}initIns(w).dash.widgets.unshift({id:xid(),...spec});toast('Widget added: '+spec.title);break}
   case 'd-rm':{const D=initIns(w).dash;D.widgets=D.widgets.filter(x=>x.id!==v);break}
   case 'd-left':case 'd-right':{const D=initIns(w).dash;const i=D.widgets.findIndex(x=>x.id===v);const j=act==='d-left'?i-1:i+1;if(i<0||j<0||j>=D.widgets.length)return;[D.widgets[i],D.widgets[j]]=[D.widgets[j],D.widgets[i]];break}
   case 'd-sample':{const D=initIns(w).dash;D.sample=a.checked;D.sampleSet=true;break}
   case 'd-reset':initIns(w).dash.widgets=xDefaultWidgets();break;
   default:return}
  xAfter()},true);
document.addEventListener('change',e=>{const t=e.target;if(!st||!st.session)return;const w=W();if(!w||!w.exec)return;const L=xList(w);const X=w.exec;
  if(t.dataset.xset&&L){L[t.dataset.xset]=t.value;xAudit(w,'Setting changed',`${t.dataset.xset==='onFailure'?'On failure':'Profile'}: ${t.value}`,L);xAfter();return}
  if(t.dataset.xcase&&L){const it=L.cases[+t.dataset.i];if(it){it[t.dataset.xcase]=t.value;xAfter()}return}
  if(t.dataset.xbr&&L){const b=t.dataset.xbr;const B=new Set(L.config.browsers);t.checked?B.add(b):B.delete(b);if(!B.size){toast('Pick at least one browser');t.checked=true;return}L.config.browsers=[...B];xAudit(w,'Configuration',`Browsers: ${L.config.browsers.join(', ')}`,L);xAfter();return}
  if(t.dataset.xcfg&&L){const k=t.dataset.xcfg;let val=t.type==='checkbox'?t.checked:t.value;if(['parallel','retries','timeoutSecs'].includes(k))val=Math.max(k==='parallel'?1:0,Math.min(k==='parallel'?8:k==='retries'?3:60,parseInt(val,10)||0));if(k==='delaySecs')val=Math.max(0,Math.min(5,parseFloat(val)||0));if(k==='env')val=val||null;L.config[k]=val;xAudit(w,'Configuration',`${k}: ${val}`,L);xAfter();return}
  if(t.dataset.xemail&&L){const k=t.dataset.xemail;L.config.email[k]=t.type==='checkbox'?t.checked:t.value;xAudit(w,'Notification',k==='to'?`Recipients: ${t.value}`:`${k}: ${L.config.email[k]}`,L);xAfter();return}
  if(t.dataset.xsmtp){X.smtp=X.smtp||{};X.smtp[t.dataset.xsmtp]=t.value;save();return}
  if(t.hasAttribute&&t.hasAttribute('data-xsmtppw')){if(t.value&&t.value!=='••••••')xSmtpPw=t.value;return}
  if(t.dataset.xsch&&L){L.schedule=L.schedule||{mode:'off'};L.schedule[t.dataset.xsch]=t.value;L.schedule.next=xNextRun(L.schedule);xAudit(w,'Schedule',L.schedule.mode==='off'?'Off':`${L.schedule.mode} at ${L.schedule.at}${L.schedule.next?' · next '+fmtT(L.schedule.next):''}`,L);xAfter();return}
  if(t.dataset.xaud){X['audit'+(t.dataset.xaud==='f'?'F':'Q')]=t.value;xAfter();return}
  if(t.dataset.ibrand){initIns(w).brand[t.dataset.ibrand]=t.value;xAfter();return}
  if(t.id==='ilogo'&&t.files[0]){const f=t.files[0];if(f.size>300000){toast('Pick a logo under 300 KB');return}const rd=new FileReader();rd.onload=()=>{initIns(w).brand.logo=rd.result;xAfter()};rd.readAsDataURL(f);return}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='xq'){const w=W();if(!w)return;initExec(w).q=t.value;const pos=t.selectionStart;render();const n=document.getElementById('xq');if(n){n.focus();n.setSelectionRange(pos,pos)}}
  if(t.id==='xpq'){const q=t.value.toLowerCase();document.querySelectorAll('.xpick').forEach(l=>{l.style.display=l.textContent.toLowerCase().includes(q)?'':'none'})}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='dprompt'){e.preventDefault();const b=document.querySelector('[data-act="d-add"]');b&&b.click()}if(e.key==='Escape'&&document.getElementById('xmodal')&&document.getElementById('xmodal').style.display==='block')xModal('')});

document.addEventListener('change',e=>{const t=e.target;if(!t.hasAttribute||!t.hasAttribute('data-xproj')||!st)return;const v=t.value;if(!st.workspaces[v])return;st.ws=v;st.ui[v]=st.ui[v]||ui0();save();render()});

/* ====== ext20b: inline tree editing, richer Execute, Run options and Insights (Preflight report) ====== */
function xCommitEdit(w,val){const X=initExec(w);const E=X.edit;const n=(val||'').trim();X.edit=null;if(!E||!n){save();render();return}
  if(E.kind==='nf'){const f={id:'F'+xid(),name:n,open:true};X.folders.push(f);xAudit(w,'Folder created',n)}
  else if(E.kind==='nl'){const nl={id:'X'+xid(),name:n,folder:E.folder||null,cases:[],profile:'Functional',onFailure:'continue',config:xDefaults(),schedule:{mode:'off',at:'09:00'},preflight:{heal:false,impact:true}};X.lists.push(nl);X.sel=nl.id;xAudit(w,'Execution list created',n,nl)}
  else if(E.kind==='rf'){const f=X.folders.find(x=>x.id===E.id);if(f&&f.name!==n){xAudit(w,'Folder renamed',`${f.name} → ${n}`);f.name=n}}
  else if(E.kind==='rl'){const l=X.lists.find(x=>x.id===E.id);if(l&&l.name!==n){xAudit(w,'Execution list renamed',`${l.name} → ${n}`,l);l.name=n}}
  save();render()}
function xInl(ph,val,icon){return `<div class="xinl">${ico(icon,14)}<input class="field" value="${esc(val||'')}" placeholder="${esc(ph)}" maxlength="80"><button class="iconbtn" data-act="x-edit-ok" title="Save">${ico('check',14)}</button><button class="iconbtn" data-act="x-edit-cancel" title="Cancel">${ico('x',14)}</button></div>`}
function xMenuHTML(X,kind,id){const m=X.menu;if(!m||m.id!==id)return '';
  if(m.confirm)return `<div class="xmenu"><div class="xmq">Delete this ${kind==='f'?'folder? Its lists stay, outside any folder.':'execution list?'}</div><div class="row"><button class="btn sm bad" data-act="x-m-del2">${ico('trash',13)} Delete</button><button class="btn sm" data-act="x-m-close">Keep</button></div></div>`;
  if(kind==='f')return `<div class="xmenu"><button data-act="x-m-new">${ico('plus',14)} New list in this folder</button><button data-act="x-m-rename">${ico('pen',14)} Rename</button><button class="dz" data-act="x-m-del">${ico('trash',14)} Delete folder</button></div>`;
  return `<div class="xmenu"><button data-act="x-m-rename">${ico('pen',14)} Rename</button><button data-act="x-m-copy">${ico('copy',14)} Duplicate</button><div class="xmh">Move to</div>${X.folders.map(f=>`<button data-act="x-m-move" data-f="${f.id}">${ico('folder',14)} ${esc(f.name)}</button>`).join('')}<button data-act="x-m-move" data-f="">${ico('out',14)} No folder</button><button class="dz" data-act="x-m-del">${ico('trash',14)} Delete list</button></div>`}
function xTree(w,X,mode){const q=(X.q||'').toLowerCase();const lists=X.lists.filter(l=>!q||l.name.toLowerCase().includes(q));const runsOf=l=>w.runs.filter(r=>r.list===l.id&&r.kind!=='preflight');const ins=mode==='ins';const E=X.edit||{};
  const status=r=>!r?'':r.state==='running'?'run':r.jobs.every(j=>j.state==='passed')?'ok':'bad';
  const lrow=l=>{const last=runsOf(l)[0];const s0=status(last);const sel=ins?(w.ins&&w.ins.list===l.id):X.sel===l.id;
    if(!ins&&E.kind==='rl'&&E.id===l.id)return xInl('List name',l.name,'list');
    return `<div class="xlwrap"><div class="xlst ${sel?'on':''} ${s0==='bad'?'isbad':''}" data-act="${ins?'i-list':'x-sel'}" data-v="${l.id}"><span class="xli">${ico('list',13)}</span><span class="grow">${esc(l.name)}</span>${s0?`<i class="xdot ${s0}" title="${s0==='ok'?'Last run passed':s0==='bad'?'Last run failed':'Running'}"></i>`:''}${ins?`<em class="xn">${runsOf(l).length}</em>`:`<button class="iconbtn xmini" data-act="x-lmenu" data-v="${l.id}" title="List actions">${ico('more',14)}</button>`}</div>${ins?'':xMenuHTML(X,'l',l.id)}</div>
     ${ins&&sel?runsOf(l).slice(0,12).map(r=>{const s1=status(r);const S=xSummary(w,r);return `<div class="xrn ${w.ins.run===r.id?'on':''} ${s1==='bad'?'isbad':''}" data-act="i-run" data-v="${r.id}"><i class="xdot ${s1}"></i><span class="grow">${fmtT(r.startedAt)}</span><span class="xpill ${s1}">${s1==='bad'?S.fail+' failed':s1==='run'?'running':'passed'}</span></div>`}).join(''):''}`};
  const folders=X.folders.map(f=>{const ls=lists.filter(l=>l.folder===f.id);const head=!ins&&E.kind==='rf'&&E.id===f.id?xInl('Folder name',f.name,'folder'):`<div class="xlwrap"><div class="xfld" data-act="x-fold" data-v="${f.id}">${ico(f.open===false?'arrow':'down',12)}<span class="xfi">${ico('folder',15)}</span><span class="grow">${esc(f.name)}</span><em class="xn">${ls.length}</em>${ins?'':`<button class="iconbtn xmini" data-act="x-fmenu" data-v="${f.id}" title="Folder actions">${ico('more',14)}</button>`}</div>${ins?'':xMenuHTML(X,'f',f.id)}</div>`;
    return head+(f.open===false?'':`<div class="xfk">${ls.map(lrow).join('')}${!ins&&E.kind==='nl'&&E.folder===f.id?xInl('New execution list','','list'):''}${!ls.length&&!(E.kind==='nl'&&E.folder===f.id)?`<div class="xe"><a href="#" data-act="x-newlist" data-v="${f.id}">${ico('plus',12)} Add a list</a></div>`:''}</div>`)}).join('');
  const loose=lists.filter(l=>!X.folders.some(f=>f.id===l.folder));
  return `<div class="xth"><b>${ins?'Reports':'Execution lists'}</b>${ins?'':`<div class="row"><button class="xtb" data-act="x-newfolder" title="New folder">${ico('folder',14)} Folder</button><button class="xtb pri" data-act="x-newlist" title="New execution list">${ico('plus',14)} List</button></div>`}</div>
   <div class="tsearch"><input class="field" id="xq" placeholder="Search lists" value="${esc(X.q||'')}"></div>
   <div class="xtree">${!ins&&E.kind==='nf'?xInl('New folder','','folder'):''}${folders}${loose.map(lrow).join('')}${!ins&&E.kind==='nl'&&!E.folder?xInl('New execution list','','list'):''}${!X.lists.length&&!X.folders.length&&!E.kind?`<div class="xempty faint sm">${ins?'Reports appear here after an execution.':'Start with a folder, then add execution lists to it.'}</div>`:''}</div>`}
const XBR_ICON={chromium:['#4C6EF5','globe'],chrome:['#2F9E44','globe'],msedge:['#1C7ED6','globe'],firefox:['#E8590C','globe'],webkit:['#5C7CFA','target']};
function xBrBadge(b,size){const [c,i]=XBR_ICON[b]||['#868E96','globe'];return `<span class="xbr" style="--bc:${c};width:${size||28}px;height:${size||28}px">${ico(i,Math.round((size||28)*0.55))}</span>`}
const xBrName=b=>(XBROWSERS.find(x=>x[0]===b)||[b,b])[1];
function xMid(w,L){const runs=w.runs.filter(r=>r.list===L.id&&r.kind!=='preflight');const live=w.runs.find(r=>r.list===L.id&&r.state==='running');const cases=w.author.cases;const last=runs.find(r=>r.state==='done');const LS=last&&xSummary(w,last);
  const done=runs.filter(r=>r.state==='done').slice(0,10).map(r=>xSummary(w,r));const avg=done.length?Math.round(done.reduce((a,s)=>a+s.rate,0)/done.length):null;const env=(envList(w).find(x=>x.id===L.config.env))||curEnv(w);
  const pre=(initExec(w).preflights||[]).find(p=>p.list===L.id);const s=L.schedule||{};
  const tile=(icon,label,val,sub,cls)=>`<div class="xov ${cls||''}"><span class="xovi">${ico(icon,18)}</span><div><small>${label}</small><b>${val}</b>${sub?`<span>${sub}</span>`:''}</div></div>`;
  const rowsOf=c=>xRows(w,c);
  return `<div class="panel xhero"><div class="xhero-top"><div><div class="xcrumb">${ico('folder',13)} ${esc((initExec(w).folders.find(f=>f.id===L.folder)||{}).name||'No folder')}</div><h2 class="xtitle">${esc(L.name)}</h2>
      <div class="xmeta">${L.config.browsers.map(b=>`<span class="xbrchip">${xBrBadge(b,18)} ${xBrName(b)}</span>`).join('')}<span class="xbrchip">${ico('layers',13)} ${L.config.parallel} in parallel</span><span class="xbrchip">${ico(L.config.headless?'zap':'live',13)} ${L.config.headless?'Headless':'Visible browser'}</span>${env?`<span class="xbrchip">${ico('env',13)} ${esc(env.name)}</span>`:''}</div></div>
     <div class="xact"><button class="btn" data-act="x-pre" ${live?'disabled':''}>${ico('shield',16)} Start preflight check</button>${live?`<button class="btn bad" data-act="x-stop" data-v="${live.id}">${ico('x',16)} Stop</button>`:`<button class="btn pri xgo" data-act="x-run">${ico('play',16)} Execute</button>`}</div></div>
    <div class="xovs">${tile('list','Test cases',L.cases.length,L.cases.length?`${L.cases.filter(i=>{const c=xCase(w,i.id);return c&&caseIssues(w,c)}).length} need attention`:'Add from Author')}
      ${tile(LS?(LS.fail?'alert':'check'):'clock','Last run',LS?(LS.fail?`${LS.fail} failed`:'Passed'):'Not run yet',last?fmtT(last.startedAt):'',LS?(LS.fail?'bad':'ok'):'')}
      ${tile('target','Pass rate',avg===null?'–':avg+'%',done.length?`average of ${done.length} run${done.length>1?'s':''}`:'')}
      ${tile('shield','Preflight',pre?(pre.ready.some(x=>!x.ok&&!x.warn)?'Needs fixes':'Ready'):'Not checked',pre?fmtT(pre.at):'',pre?(pre.ready.some(x=>!x.ok&&!x.warn)?'warn':'ok'):'')}
      ${tile('clock','Schedule',s.mode&&s.mode!=='off'?({once:'Once',daily:'Daily',weekdays:'Weekdays',weekly:'Weekly'}[s.mode]||s.mode)+' '+(s.at||''):'Off',s.next?'next '+fmtT(s.next):'')}</div>
    <div class="xflow">${[['shield','Preflight','Impact analysis and self-healing'],['play','Execute',`${L.config.browsers.length} browser${L.config.browsers.length>1?'s':''} · ${L.config.parallel} in parallel`],['flow','Report','Insights, RCA and email']].map(([i,t,d],k)=>`<div class="xfs"><span class="xfn">${k+1}</span><span class="xfic">${ico(i,16)}</span><div><b>${t}</b><small>${d}</small></div></div>${k<2?'<span class="xfa"></span>':''}`).join('')}</div>
    <div class="xbar"><label><span class="faint xs">Profile type</span><select class="field" data-xset="profile">${XPROFILES.map(p=>`<option ${L.profile===p?'selected':''}>${p}</option>`).join('')}</select></label>
     <label><span class="faint xs">On failure</span><div class="xseg">${XFAIL.map(([k,l])=>`<button class="${L.onFailure===k?'on':''}" data-act="x-onfail" data-v="${k}">${ico(k==='halt'?'pause':k==='rerun'?'route':'play',13)} ${l}</button>`).join('')}</div></label>
     <span class="faint xs xhint">${L.onFailure==='halt'?'Stops the whole run at the first failed test case.':L.onFailure==='rerun'?`Runs a failed test case again, up to ${L.config.retries} time${L.config.retries===1?'':'s'}, before marking it failed.`:'Marks the failure and carries on with the next test case.'}</span>
     <span class="grow"></span><button class="btn" data-act="x-add">${ico('plus',16)} Add test cases</button></div></div>
   ${live?xLive(w,live):''}
   <section class="panel xtable"><div class="xtr xth2"><span>#</span><span>Name</span><span>Risk</span><span>Input value</span><span>On failure</span><span></span></div>
    ${L.cases.length?L.cases.map((it,i)=>{const c=cases.find(x=>x.id===it.id);if(!c)return `<div class="xtr"><span>${i+1}</span><span class="faint">Deleted test case</span><span></span><span></span><span></span><button class="iconbtn" data-act="x-rm" data-v="${i}">${ico('trash',14)}</button></div>`;const rk=xRisk(w,c);const rows=rowsOf(c);const n=caseIssues(w,c);
      const lj=last&&last.jobs.find(j=>j.caseId===c.id);const ls=lj?(lj.state==='passed'?'ok':lj.state==='failed'?'bad':''):'';
      return `<div class="xtr ${ls==='bad'?'isbad':''}"><span class="faint">${i+1}</span><span class="xname">${ls?`<i class="xdot ${ls}" title="Last run: ${lj.state}"></i>`:''}${TC||''}<span>${esc(c.name)}</span>${n?`<span class="twarn" title="${n} incomplete steps">!</span>`:''}</span><span>${rk.score?`<span class="tag r-${rk.pr}">${rk.pr} ${rk.score}</span>`:'<span class="faint xs">–</span>'}</span>
       <span><select class="field sm" data-xcase="input" data-i="${i}"><option value="default">Default data</option>${rows.map((r,k)=>`<option value="${esc(r.id)}" ${it.input===r.id?'selected':''}>${esc(r.kind||'Row '+(k+1))}</option>`).join('')}${rows.length>1?`<option value="all" ${it.input==='all'?'selected':''}>All ${rows.length} rows</option>`:''}</select></span>
       <span><select class="field sm" data-xcase="onFailure" data-i="${i}"><option value="inherit">List setting</option>${XFAIL.map(([k,l])=>`<option value="${k}" ${it.onFailure===k?'selected':''}>${l}</option>`).join('')}</select></span>
       <span class="row nowrap"><button class="iconbtn" data-act="x-up" data-v="${i}" title="Move up">${ico('up',14)}</button><button class="iconbtn" data-act="x-rm" data-v="${i}" title="Remove from list">${ico('trash',14)}</button></span></div>`}).join(''):`<div class="xempty2"><span class="xovi big">${ico('list',22)}</span><b>No test cases yet</b><span class="faint sm">Add the Author test cases this list should run.</span><button class="btn pri sm" data-act="x-add">${ico('plus',14)} Add test cases</button></div>`}</section>
   ${runs.length?`<section class="panel"><div class="between"><h3>Recent runs</h3><button class="btn sm" data-act="x-insights">${ico('flow',14)} Open in Insights</button></div><div class="xruns">${runs.slice(0,6).map(r=>{const S=xSummary(w,r);const k=r.state==='running'?'run':S.fail?'bad':'ok';return `<div class="xrun ${k==='bad'?'isbad':''}" data-act="x-openrun" data-v="${r.id}"><i class="xdot ${k}"></i><span class="grow"><b>${fmtT(r.startedAt)}</b> <span class="faint xs">${esc(r.profile||'')}</span></span><span class="row nowrap">${(r.config.browsers||[]).map(b=>xBrBadge(b,20)).join('')}</span><span class="xpill ${k}">${k==='run'?'running':S.fail?`${S.fail} failed`:`${S.pass} passed`}</span><span class="faint xs">${fmtDur(S.ms)}</span></div>`}).join('')}</div></section>`:''}`}
function xNone(w,X){return `<div class="panel xwelcome"><div class="xwl-art">${['shield','play','flow'].map((i,k)=>`<span class="xwl-c c${k}">${ico(i,26)}</span>`).join('<span class="xwl-l"></span>')}</div><h2>${X.lists.length?'Pick an execution list':'Run your tests with confidence'}</h2><p class="faint">Group Author test cases into execution lists, check them with a preflight, then run them in any browser, in parallel, on a schedule or from CI.</p>
  <div class="xwl-feats">${[['folder','Folders and lists','Organise by release, process or team'],['shield','Preflight','Impact analysis and self-healing before you run'],['layers','Parallel and cross-browser','Chrome, Edge, Firefox and Safari (WebKit)'],['route','Anywhere','Scheduler, Azure DevOps, GitHub, Jenkins, GitLab, Docker, Harness']].map(([i,t,d])=>`<div class="xwf"><span class="xovi">${ico(i,18)}</span><b>${t}</b><small>${d}</small></div>`).join('')}</div>
  <div class="row" style="justify-content:center"><button class="btn" data-act="x-newfolder">${ico('folder',16)} New folder</button><button class="btn pri" data-act="x-newlist">${ico('plus',16)} New execution list</button></div></div>`}
function xConfig(w,L){const c=L.config;const envs=envList(w);const em=c.email;
  const sec=(t,i,b,open)=>`<details class="xsec" ${open?'open':''}><summary><span class="xsi">${ico(i,14)}</span>${t}</summary><div class="xsb">${b}</div></details>`;
  return sec('Execution target','globe',`<div class="xbrs">${XBROWSERS.map(([k,l])=>`<label class="xbrt ${c.browsers.includes(k)?'on':''}"><input type="checkbox" data-xbr="${k}" ${c.browsers.includes(k)?'checked':''}>${xBrBadge(k,30)}<span>${l}</span><i class="xbrk">${ico('check',11)}</i></label>`).join('')}</div>
     <div class="xrow2"><label><span class="faint xs">Parallel tests</span><div class="xstep"><button data-act="x-par" data-v="-1">−</button><b>${c.parallel}</b><button data-act="x-par" data-v="1">+</button></div></label>
     <label class="xswitch"><input type="checkbox" data-xcfg="headless" ${c.headless?'checked':''}><i></i><span>Headless mode</span></label></div>
     <p class="faint xs">Each test case runs in its own browser, up to ${c.parallel} at once.${c.browsers.length>1?` Every case runs once per browser (${c.browsers.length}).`:''} Chrome and Edge use the browsers installed on this machine; Safari runs on WebKit.</p>`,true)+
   sec('Environment','env',`<select class="field" data-xcfg="env"><option value="">Current: ${esc((curEnv(w)||{}).name||'none')}</option>${envs.map(e=>`<option value="${e.id}" ${c.env===e.id?'selected':''}>${esc(e.name)} · ${esc(e.url)}</option>`).join('')}</select><p class="faint xs">Passwords stay in memory only and reach the browser workers through their environment, never a file.</p>`,true)+
   sec('Run settings','cog',`<div class="xrow2"><label><span class="faint xs">Screenshots</span><select class="field" data-xcfg="screenshots"><option value="failures" ${c.screenshots==='failures'?'selected':''}>On failure</option><option value="all" ${c.screenshots==='all'?'selected':''}>Every step</option></select></label>
     <label><span class="faint xs">Re-runs on failure</span><input class="field" type="number" min="0" max="3" data-xcfg="retries" value="${c.retries}"></label></div>
     <div class="xrow2"><label><span class="faint xs">Step timeout (s)</span><input class="field" type="number" min="2" max="60" data-xcfg="timeoutSecs" value="${c.timeoutSecs}"></label>
     <label><span class="faint xs">Pause between steps (s)</span><input class="field" type="number" min="0" max="5" step="0.1" data-xcfg="delaySecs" value="${c.delaySecs??0.3}"></label></div>
     <label class="xswitch"><input type="checkbox" data-xcfg="verify" ${c.verify?'checked':''}><i></i><span>Wait and verify every action</span></label>`,true)+
   sec('Notification','send',`<label class="xswitch"><input type="checkbox" data-xemail="on" ${em.on?'checked':''}><i></i><span>Email the report and execution summary</span></label>
     <input class="field" data-xemail="to" placeholder="name@company.com, team@company.com" value="${esc(em.to||'')}">
     <div class="xrow2"><label><span class="faint xs">Send</span><select class="field" data-xemail="when"><option value="always" ${em.when==='always'?'selected':''}>After every run</option><option value="failures" ${em.when==='failures'?'selected':''}>Only when something fails</option></select></label>
     <label class="xswitch"><input type="checkbox" data-xemail="pdf" ${em.pdf?'checked':''}><i></i><span>Attach the report</span></label></div>
     <details class="xsmtp"><summary class="faint xs">Mail server (SMTP)</summary><div class="xrow2"><input class="field" data-xsmtp="host" placeholder="smtp.office365.com" value="${esc((initExec(w).smtp||{}).host||'')}"><input class="field" data-xsmtp="port" placeholder="587" value="${esc((initExec(w).smtp||{}).port||'')}"></div><div class="xrow2"><input class="field" data-xsmtp="user" placeholder="Sender account" value="${esc((initExec(w).smtp||{}).user||'')}"><input class="field" type="password" data-xsmtppw placeholder="Password (memory only)" value="${xSmtpPw?'••••••':''}"></div><p class="faint xs">Without a mail server, Avo Assure opens your mail app with the summary.</p></details>
     <button class="btn sm" data-act="x-email-test">${ico('send',14)} Send the last report now</button>`,em.on)}
const XCI=[['ado','Azure DevOps','Az','#0078D4','Pipeline YAML with test results'],['gha','GitHub Actions','GH','#24292F','Workflow with report artifact'],['jenkins','Jenkins','Je','#D24939','Declarative Jenkinsfile'],['gitlab','GitLab CI','GL','#FC6D26','Pipeline with JUnit report'],['docker','Docker','Do','#1D63ED','Runner image'],['compose','Compose','Co','#2496ED','One-command local run'],['harness','Harness','Ha','#00ADE4','CI stage with JUnit'],['package','Package','{ }','#673ECC','Execution package (JSON)']];
function xOps(w,L){const s=L.schedule||{mode:'off'};const F=xCiFiles(w,L);const k=initExec(w).ciTab||'ado';const cur=F[k];const ci=XCI.find(x=>x[0]===k);
  const modes=[['off','Off','x'],['once','Once','target'],['daily','Daily','clock'],['weekdays','Weekdays','layers'],['weekly','Weekly','book']];
  return `<div class="xopcard"><div class="xoph"><span class="xovi">${ico('clock',18)}</span><div><b>Scheduler</b><small>${s.mode==='off'||!s.mode?'Not scheduled':s.next?'Next run '+fmtT(s.next):'Pick a time in the future'}</small></div>${s.mode&&s.mode!=='off'?'<span class="xpill ok">On</span>':''}</div>
     <div class="xmodes">${modes.map(([v,l,i])=>`<button class="${(s.mode||'off')===v?'on':''}" data-act="x-schm" data-v="${v}">${ico(i,14)}<span>${l}</span></button>`).join('')}</div>
     ${s.mode&&s.mode!=='off'?`<div class="xrow2"><label><span class="faint xs">Time</span><input class="field" type="time" data-xsch="at" value="${esc(s.at||'09:00')}"></label>${s.mode==='once'?`<label><span class="faint xs">Date</span><input class="field" type="date" data-xsch="date" value="${esc(s.date||new Date().toISOString().slice(0,10))}"></label>`:s.mode==='weekly'?`<label><span class="faint xs">Day</span><select class="field" data-xsch="day">${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=>`<option value="${i}" ${+(s.day||1)===i?'selected':''}>${d}</option>`).join('')}</select></label>`:'<span></span>'}</div>
     <p class="faint xs">Runs while Avo Assure and the live recorder are open.${xCron(s)?` For unattended runs use a pipeline below (cron <span class="mono">${xCron(s)}</span>).`:''}${s.last?` Last scheduled run ${fmtT(s.last)}.`:''}</p>`:''}</div>
   <div class="xopcard"><div class="xoph"><span class="xovi">${ico('route',18)}</span><div><b>DevOps / CI, Docker and Harness</b><small>Run this list anywhere with the same runner</small></div></div>
     <div class="xcig">${XCI.map(([v,l,m,c,d])=>`<button class="xcit ${k===v?'on':''}" data-act="x-ci" data-v="${v}" title="${esc(d)}"><span class="xmono" style="--mc:${c}">${m}</span><span>${l}</span></button>`).join('')}</div>
     <div class="xcifile"><div class="between"><span class="row"><span class="xmono sm" style="--mc:${ci[3]}">${ci[2]}</span><span><b class="xs">${ci[1]}</b><br><span class="mono xs faint">${esc(cur.name)}</span></span></span><span class="row"><button class="btn sm" data-act="x-ci-copy">${ico('copy',14)} Copy</button><button class="btn sm" data-act="x-ci-dl">${ico('dl',14)} Download</button></span></div>
     <pre class="xcode">${esc(cur.text.length>2600?cur.text.slice(0,2600)+'\n…':cur.text)}</pre></div>
     <button class="btn sm" data-act="x-ci-all">${ico('dl',14)} Download the package and all pipeline files</button>
     <p class="faint xs">Put <span class="mono">recorder-bridge.js</span> and the package in an <span class="mono">avo</span> folder in your repository. Secrets come from your pipeline’s secret store. Results: <span class="mono">avo-reports/report.html</span> and <span class="mono">junit.xml</span>.</p></div>`}
/* Insights: Reports, Preflight, Dashboard, Report design */
function viewInsights(){const w=W();if(!w)return needWs('Insights');initAuthor(w);const X=initExec(w);const I=initIns(w);const tab=I.tab||'reports';
  const head=`<div class="ahead"><div><h1>Insights</h1><div class="chips">${xProj(w)}<span class="chip">${w.runs.filter(r=>r.kind!=='preflight').length} runs</span><span class="chip">${(X.preflights||[]).length} preflights</span></div></div><nav class="avt">${[['reports','docs','Reports'],['preflight','shield','Preflight'],['dashboard','grid','Dashboard'],['brand','pen','Report design']].map(([k,i,l])=>`<button class="${tab===k?'on':''}" data-act="i-tab" data-v="${k}">${ico(i,16)} ${l}</button>`).join('')}</nav></div>`;
  if(tab==='dashboard')return head+xDash(w,I);if(tab==='brand')return head+xBrand(w,I);if(tab==='preflight')return head+xPreView(w,X,I);
  const run=w.runs.find(r=>r.id===I.run)||null;
  return head+`<div class="awork"><aside class="panel xleft">${xTree(w,X,'ins')}</aside><section>${run?xReport(w,run,I):`<div class="panel xwelcome"><div class="xwl-art"><span class="xwl-c c2">${ico('docs',26)}</span></div><h2>${w.runs.length?'Pick a run':'No reports yet'}</h2><p class="faint">${w.runs.length?'Pick an execution list on the left, then one of its runs.':'Run an execution list in Execute; its report appears here with screenshots, root-cause analysis and a business summary.'}</p></div>`}</section></div>`}
function xPreView(w,X,I){const P=X.preflights||[];const sel=P.find(p=>p.id===I.pre)||P[0];
  if(!P.length)return `<div class="panel xwelcome"><div class="xwl-art"><span class="xwl-c c0">${ico('shield',26)}</span></div><h2>No preflight reports yet</h2><p class="faint">Open an execution list in Execute and click “Start preflight check”. Impact analysis and self-healing results appear here.</p></div>`;
  const run=sel.runId&&w.runs.find(r=>r.id===sel.runId);const RS=run&&xSummary(w,run);const bad=sel.ready.filter(x=>!x.ok&&!x.warn).length,warn=sel.ready.filter(x=>x.warn).length;
  const im=sel.impact||[];const lv=k=>im.filter(x=>x.level===k).length;const heals=(run&&run.heals)||[];
  return `<div class="awork"><aside class="panel xleft"><div class="xth"><b>Preflight reports</b></div><div class="xtree">${P.map(p=>{const b=p.ready.some(x=>!x.ok&&!x.warn);return `<div class="xrn ${p===sel?'on':''} ${b?'isbad':''}" data-act="i-pre" data-v="${p.id}"><i class="xdot ${b?'bad':'ok'}"></i><span class="grow"><b class="xs">${esc(p.listName)}</b><br><span class="faint xs">${fmtT(p.at)}</span></span><span class="xpill ${b?'bad':'ok'}">${b?bad+' to fix':'ready'}</span></div>`}).join('')}</div></aside>
   <section class="xmid"><div class="panel xrbanner ${bad?'bad':'ok'}"><div><small>PREFLIGHT · ${esc(sel.listName)}</small><h2>${bad?`${bad} item${bad>1?'s':''} to fix before running`:'Ready to execute'}</h2><span>${fmtT(sel.at)} · by ${esc(sel.by)}${sel.impact?' · impact analysis':''}${sel.heal?' · self-healing':''}</span></div><span class="xbig">${ico(bad?'alert':'check',30)}</span></div>
    <div class="xkpis">${[[sel.ready.filter(x=>x.ok).length,'Checks passed','ok','check'],[bad,'To fix',bad?'bad':'','alert'],[warn,'Warnings',warn?'warnk':'','alert'],[lv('High'),'High impact',lv('High')?'bad':'','target'],[lv('Medium'),'Medium impact','','layers'],[heals.length,'Locators healed',heals.length?'acc':'','heal']].map(([v,l,c,i])=>`<div class="xkpi ${c}"><span class="xki">${ico(i,15)}</span><b>${v}</b><small>${l}</small></div>`).join('')}</div>
    <section class="panel"><h3>${ico('check',16)} Readiness</h3><div class="xchk2">${sel.ready.map(x=>`<div class="${x.ok?'ok':x.warn?'warn':'bad'}">${ico(x.ok?'check':'alert',15)} ${esc(x.t)}</div>`).join('')}</div></section>
    <section class="panel"><h3>${ico('target',16)} Impact analysis</h3>${sel.impact?`<div class="ximp"><div class="xir xih"><span>Test case</span><span>Risk</span><span>Impact</span><span>Why</span><span>Recommendation</span></div>${im.map(x=>`<div class="xir ${x.level==='High'?'isbad':''}"><span>${esc(x.name)}</span><span>${x.score?`<span class="tag r-${x.pr}">${x.score}</span>`:'–'}</span><span><span class="tag r-${x.level}">${x.level}</span></span><span class="xs">${x.reasons.map(esc).join('<br>')||'<span class="faint">No changes</span>'}</span><span class="xs">${x.rec}</span></div>`).join('')}</div>`:'<p class="faint sm">Impact analysis was not selected for this preflight.</p>'}</section>
    <section class="panel"><h3>${ico('heal',16)} Self-healing</h3>${!sel.heal?'<p class="faint sm">Self-healing was not selected for this preflight.</p>':!run?'<p class="faint sm">The self-healing run did not start (is the live recorder running?).</p>':`<div class="xrow3"><span class="xpill ${run.state==='running'?'run':RS.fail?'bad':'ok'}">${run.state==='running'?'Running':RS.fail?`${RS.fail} of ${RS.total} could not complete`:'All test cases completed'}</span><span class="faint xs">${esc((run.config.browsers||[]).join(', '))} · headless · ${fmtDur(RS.ms)}</span></div>
      ${heals.length?`<div class="ximp"><div class="xir xih x4"><span>Element</span><span>Test case</span><span>Old locator</span><span>New locator</span></div>${heals.map(h=>`<div class="xir x4"><span><b>${esc(h.el)}</b><br><span class="faint xs">${esc(h.screen)}</span></span><span class="xs">${esc(h.test)}</span><span class="mono xs">${esc(h.from)}</span><span class="mono xs okt">${esc(h.to)}</span></div>`).join('')}</div>`:`<p class="faint sm">${run.state==='running'?'Healing results appear when the run finishes.':'No locator needed repair: every element was found where the Repository expects it.'}</p>`}
      ${run.state==='done'&&RS.fail?`<p class="xs">Steps that could not be healed are in the run report.</p><button class="btn sm" data-act="i-openrun" data-v="${run.id}" data-l="${run.list}">${ico('docs',14)} Open the run report</button>`:''}`}</section></section></div>`}
function xReport(w,r,I){const S=xSummary(w,r);const fails=r.jobs.filter(j=>j.state==='failed');const k=r.state==='running'?'run':S.fail?'bad':'ok';
  return `<div class="panel xrbanner ${k}"><div><small>${esc(r.listName)} · ${esc(r.profile||'')}${r.kind==='preflight'?' · PREFLIGHT':''}</small><h2>${k==='run'?'Running…':S.fail?`Failed · ${S.fail} of ${S.total} test case${S.total>1?'s':''}`:`Passed · all ${S.total} test case${S.total>1?'s':''}`}</h2><span>${fmtT(r.startedAt)} · ${esc(r.env||'')} · ${r.config.parallel} in parallel${r.config.headless?' · headless':''} · by ${esc(r.by||'')}</span><div class="row" style="margin-top:8px">${(r.config.browsers||[]).map(b=>`<span class="xbrchip lt">${xBrBadge(b,18)} ${xBrName(b)}</span>`).join('')}</div></div><span class="xbig">${ico(k==='bad'?'alert':k==='run'?'live':'check',30)}</span></div>
   <div class="panel"><div class="between"><div class="xkpis grow">${[[S.rate+'%','Pass rate',S.fail?'bad':'ok','target'],[S.conf+'%','Release confidence','acc','shield'],[S.pass,'Passed','ok','check'],[S.fail,'Failed',S.fail?'bad':'','alert'],[fmtDur(S.ms),'Total test time','','clock'],[S.healed,'Locators healed','','heal']].map(([v,l,c,i])=>`<div class="xkpi ${c}"><span class="xki">${ico(i,15)}</span><b>${v}</b><small>${l}</small></div>`).join('')}</div></div>
    <div class="row xdls"><button class="btn" data-act="i-dl" data-v="business">${ico('docs',16)} Business summary</button><button class="btn" data-act="i-dl" data-v="pdf">${ico('file',16)} PDF with screenshots</button><button class="btn pri" data-act="i-dl" data-v="web">${ico('globe',16)} Web report</button></div></div>
   <section class="panel"><h3>${ico('brain',16)} Business summary</h3><p>${esc(xBizText(w,r,S))}</p></section>
   ${fails.length?`<section class="panel xrcap"><h3 class="xbadc">${ico('alert',16)} Root-cause analysis · ${fails.length} failure${fails.length>1?'s':''}</h3>${fails.map(j=>{const R=xRCA(w,j);if(!R)return '';return `<div class="rca"><div class="between"><b>${esc(j.name)} <span class="faint xs">${esc(j.browser||'')}${j.attempt>1?` · ${j.attempt} attempts`:''}</span></b><span class="tag r-High">${esc(R.cause)}</span></div>
      <div class="rcag"><div><div class="rcak">Failed step</div><div>${esc(R.step)}${R.group?`<div class="faint xs">${esc(R.group)}</div>`:''}</div><div class="rcak">Expected</div><div>${esc(R.expected)}</div><div class="rcak">Actual</div><div class="xbadc">${esc(R.actual)}</div>${R.facts.title?`<div class="rcak">Page</div><div class="xs">${esc(R.facts.title)}<br><span class="faint">${esc(R.facts.url||'')}</span></div>`:''}</div>
      ${R.shot?`<img class="rcashot" src="${R.shot}" alt="Screenshot at the failed step" data-act="i-zoom">`:'<div class="faint xs">No screenshot</div>'}</div>
      <div class="rcai"><b>${ico('spark',14)} Summary</b><p>${esc(R.summary)}</p><b>Suggested fix</b><ul>${R.fixes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><div class="row"><button class="btn sm" data-act="i-open-case" data-v="${j.caseId}">${ico('pen',14)} Open in Author</button><button class="btn sm" data-act="i-rerun" data-v="${r.id}" data-c="${j.caseId}">${ico('play',14)} Re-run this case</button></div></div></div>`}).join('')}</section>`:''}
   <section class="panel"><h3>${ico('list',16)} Results</h3>${r.jobs.map(j=>{const res=j.result||{};const steps=res.steps||[];const k2=j.state==='passed'?'ok':j.state==='failed'?'bad':'';return `<details class="xres ${k2==='bad'?'isbad':''}" ${k2==='bad'?'open':''}><summary><i class="xdot ${k2}"></i><b class="grow">${esc(j.name)}</b>${j.browser?xBrBadge(j.browser,20):''}<span class="xpill ${k2}">${j.state}</span><span class="faint xs">${steps.length} steps · ${fmtDur(res.endedAt&&res.startedAt?res.endedAt-res.startedAt:0)}</span></summary>
     <div class="xsteps">${steps.map(s=>`<div class="xst ${s.ok?(s.skipped?'skip':'ok'):'bad'}"><span class="mono xs">${s.i+1}</span><span class="grow">${esc(s.label)}${s.value?` <span class="ochip">${esc(s.value)}</span>`:''}${s.healed?' <span class="tag">healed</span>':''}${!s.ok?`<div class="xbadc xs">${esc(s.reason)}</div>`:''}</span><span class="faint xs">${s.skipped?'skipped':fmtDur(s.ms)}</span>${s.shot?`<img class="xthumb" src="${s.shot}" alt="Step ${s.i+1} screenshot" data-act="i-zoom">`:''}</div>`).join('')}${res.finalShot?`<div class="xst ok"><span class="mono xs">✓</span><span class="grow faint xs">Final screen</span><img class="xthumb" src="${res.finalShot}" alt="Final screen" data-act="i-zoom"></div>`:''}</div></details>`}).join('')}</section>`}
document.addEventListener('click',e=>{const a=e.target.closest('[data-act]');if(!a||!st||!st.session)return;const act=a.dataset.act;if(!['x-onfail','x-par','x-schm','i-pre','i-openrun'].includes(act))return;const w=W();if(!w)return;const X=initExec(w);const L=xList(w);const v=a.dataset.v;
  if(act==='x-onfail'&&L){L.onFailure=v;xAudit(w,'Setting changed','On failure: '+v,L)}
  if(act==='x-par'&&L){L.config.parallel=Math.max(1,Math.min(8,L.config.parallel+(+v)));xAudit(w,'Configuration','parallel: '+L.config.parallel,L)}
  if(act==='x-schm'&&L){L.schedule=L.schedule||{at:'09:00'};L.schedule.mode=v;L.schedule.next=xNextRun(L.schedule);xAudit(w,'Schedule',v==='off'?'Off':`${v} at ${L.schedule.at||'09:00'}`,L)}
  if(act==='i-pre')initIns(w).pre=v;
  if(act==='i-openrun'){const I=initIns(w);I.tab='reports';I.list=a.dataset.l;I.run=v}
  save();render()},true);
document.addEventListener('keydown',e=>{const t=e.target;if(!t.closest||!t.closest('.xinl'))return;const w=W();if(!w)return;if(e.key==='Enter'){e.preventDefault();xCommitEdit(w,t.value)}else if(e.key==='Escape'){initExec(w).edit=null;save();render()}});
document.addEventListener('mousedown',e=>{if(!st||!st.session)return;const w=W();if(!w||!w.exec||!w.exec.menu)return;if(e.target.closest('.xmenu,.xmini'))return;w.exec.menu=null;document.querySelectorAll('.xmenu').forEach(m=>m.remove())});
setInterval(()=>{const i=document.querySelector('.xinl input');if(i&&document.activeElement!==i&&!i.dataset.f){i.dataset.f=1;i.focus();i.select()}},150);
