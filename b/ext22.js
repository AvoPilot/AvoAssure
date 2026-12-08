/* ====== ext22: import an RSAT migration package (made by rsat2avo) into Author and Execute ====== */
const RM_LBL={ok:'Ready',check:'Check once',attention:'Needs attention'};
let rmPending=null;/* the package being previewed; kept in memory only */
async function importCases(w,file){let j=null;try{j=JSON.parse(await file.text())}catch(e){}
  if(j&&j.format==='avo-migration'){if(j.version>1){toast('This migration package was made by a newer rsat2avo. Update Avo Assure first.');return}rmPending=j;rmPreview(w,'all');return}
  return importCasesBase22(w,file)}
function rmCounts(j,mode){const own=j.cases.filter(c=>!c.derivedFrom);const take=c=>mode==='all'||c.status!=='attention';return {own:own.length,take:own.filter(take).length,rows:j.cases.filter(c=>c.derivedFrom&&take(c)&&take(j.cases.find(p=>p.key===c.derivedFrom)||{})).length}}
function rmPreview(w,mode){const j=rmPending;if(!j)return;const S=j.summary;const C=rmCounts(j,mode);const pill=l=>`<span class="rmpill ${l}">${RM_LBL[l]}</span>`;
  xModal(`<div class="between"><h2>${ico('import',20)} Import from RSAT</h2><button class="iconbtn" data-act="rm-close">${ico('x',18)}</button></div>
   <p class="faint sm">${esc(j.generator)} · ${esc((j.createdAt||'').slice(0,16).replace('T',' '))}${j.source&&j.source.manifest&&j.source.manifest.plan?` · Azure DevOps test plan ${esc(j.source.manifest.plan.id)} ${esc(j.source.manifest.plan.name||'')}`:''}</p>
   <div class="rmtiles"><div class="rmt ok"><b>${S.ready}</b><small>ready</small></div><div class="rmt check"><b>${S.check}</b><small>check once</small></div><div class="rmt attention"><b>${S.attention}</b><small>need attention</small></div><div class="rmt"><b>${S.derived}</b><small>derived (become data rows)</small></div></div>
   <div class="rmlist">${j.cases.map(c=>`<div class="rmrow">${pill(c.status)}<b>${esc(c.adoId||c.key)}</b><span class="grow">${esc(c.title)}${c.derivedFrom?` <span class="faint xs">data row of ${esc(c.derivedFrom.replace('ado:',''))}</span>`:''}</span><span class="faint xs">${c.issues.filter(i=>i.level==='attention').length?`${c.issues.filter(i=>i.level==='attention').length} to fix`:c.issues.length?`${c.issues.length} to check`:''}</span></div>`).join('')}</div>
   <div class="rmopts"><label class="rmopt"><input type="radio" name="rmmode" data-act="rm-mode" data-v="all" ${mode==='all'?'checked':''}><span><b>Import all ${S.cases-S.derived} test cases</b><br><span class="faint xs">Steps that need a person are marked “Needs review”; a run pauses there so you can record the step.</span></span></label>
    <label class="rmopt"><input type="radio" name="rmmode" data-act="rm-mode" data-v="ready" ${mode==='ready'?'checked':''}><span><b>Only test cases that are ready or need a check</b><br><span class="faint xs">Leaves out the ${j.cases.filter(c=>!c.derivedFrom&&c.status==='attention').length} that need attention; import them later after fixing them in RSAT.</span></span></label>
    <label class="rmopt"><input type="checkbox" id="rmLists" checked><span><b>Create an execution list for each RSAT suite</b> <span class="faint xs">(${j.suites.length}: ${j.suites.map(s=>esc(s.name)).join(', ')})</span></span></label></div>
   ${j.defaults&&(j.defaults.testUser||j.defaults.company)?`<p class="rmnote">${ico('user',14)}<span>RSAT ran these tests as <b>${esc(j.defaults.testUser||'its test user')}</b>${j.defaults.company?` in company <b>${esc(j.defaults.company)}</b>`:''}. Run them with an Avo Assure environment that signs in as that user, or one with the same roles. Passwords are not part of the package.</span></p>`:''}
   <p class="faint xs">Importing again updates the same test cases and lists instead of adding copies.</p>
   <div class="row end"><button class="btn" data-act="rm-close">Cancel</button><button class="btn pri" data-act="rm-go" data-v="${mode}">${ico('import',16)} Import ${C.take} test case${C.take===1?'':'s'}${C.rows?` and ${C.rows} data row${C.rows===1?'':'s'}`:''}</button></div>`)}
/* an element from the package: found again by name on its screen, or created with its D365 control locator */
function rmEl(w,spec){const s=mScreen(w,spec.screen||'Application');let e=s.els.find(x=>x.name.toLowerCase()===String(spec.name).toLowerCase()&&(x.type===spec.type||!spec.type||x.fromRsat));
  if(!e){e=mkEl(s.name,spec.name,spec.type||'button',s.els.length);e.intent=`${spec.name}${spec.section?` in “${spec.section}”`:''} on the ${s.name} form`;e.dna.business.process=w.process;e.dna.business.section=spec.section||s.name;e.fromRsat=true;e.score=spec.expr?90:74;s.els.push(e)}
  e.dna.technical=e.dna.technical||{};if(spec.expr&&!e.dna.technical.playwright)e.dna.technical.playwright=spec.expr;if(spec.ctl)e.dna.technical.controlName=spec.ctl;return e}
function rmImport(w,mode,lists){const j=rmPending;if(!j)return;initAuthor(w);const A=w.author;
  const take=c=>mode==='all'||c.status!=='attention';
  let F=A.folders.find(f=>f.rsat);if(!F){F={id:'F'+uid(),name:'Migrated from RSAT',open:true,parent:null,rsat:true};A.folders.push(F)}
  const byKey=new Map(j.cases.map(c=>[c.key,c]));const made=new Map();let created=0,updated=0,rows=0;const sl=stdSignInLib(w);
  for(const pc of j.cases.filter(c=>!c.derivedFrom&&take(c))){
    const groups=[];if(sl)groups.push({id:'g'+uid(),name:'Sign in',desc:'Reusable sign-in',steps:[{id:uid(),a:'Library',lib:sl.id}]});
    const whole=pc.issues.filter(i=>i.level==='attention'&&!i.step);
    if(whole.length)groups.push({id:'g'+uid(),name:'Before you run',desc:'Problems the RSAT migration found in this test case as a whole.',rsat:true,steps:whole.map(i=>({id:uid(),a:'Review',val:i.msg,mig:{level:'attention',why:i.msg}}))});
    for(const g of pc.groups){const notes=g.steps.filter(s=>s.level!=='ok'&&s.why).map(s=>`${RM_LBL[s.level]}: ${s.why}`);
      groups.push({id:'g'+uid(),name:g.name,desc:[g.desc,...notes].filter(Boolean).join(' '),rsat:true,steps:g.steps.flatMap(s=>s.ir.map(x=>{const st={id:uid(),a:x.a,val:x.val||'',col:x.col||null};if(x.el)st.el=rmEl(w,x.el).id;if(x.out)st.out=x.out;if(x.opt)st.optional=true;if(s.level!=='ok')st.mig={level:s.level,why:s.why,rsat:s.action};return st}))})}
    /* data: the test case's values as the main row, each derived test case as one more row */
    const der=j.cases.filter(c=>c.derivedFrom===pc.key&&take(c));const cols=[...new Set([pc,...der].flatMap(c=>Object.keys(c.data||{})))];
    let c=A.cases.find(x=>x.migKey===pc.key);const name=`RSAT ${pc.adoId} · ${pc.title}`;
    let t=c&&c.table&&tbl(w,c.table);
    if(cols.length){if(!t){t={id:'T'+uid(),name:`${pc.title} data`,cols:[],rows:[],src:`RSAT test case ${pc.adoId}`,updated:now()};A.tables.push(t)}
      t.cols=cols.map(n=>({name:n,type:/quantity|amount|price|percent/i.test(n)?'number':/date/i.test(n)?'date':'text'}));
      t.rows=[{id:pc.key,kind:'positive',v:Object.fromEntries(cols.map(k=>[k,(pc.data||{})[k]??'']))},...der.map(d=>({id:d.key,kind:`RSAT ${d.adoId} · ${d.title.replace(pc.title,'').replace(/^\s*[–-]\s*/,'')||'data'}`,v:Object.fromEntries(cols.map(k=>[k,(d.data||{})[k]??(pc.data||{})[k]??'']))}))];t.updated=now();rows+=der.length}
    const objective=`Migrated from RSAT test case ${pc.adoId} (recording “${pc.recording}”). ${RM_LBL[pc.status]}${pc.issues.length?`: ${pc.issues.filter(i=>i.level!=='ok').map(i=>(i.step?`step ${i.step}: `:'')+i.msg).join(' ')}`:'.'}`;
    if(c){Object.assign(c,{name,groups,table:t?t.id:null,updated:now(),by:who(),objective,mig:{adoId:pc.adoId,status:pc.status,issues:pc.issues,company:pc.company,testUser:pc.testUser,at:isoNow()}});updated++}
    else{c={id:'C'+uid(),name,folder:F.id,src:'rsat',importedFrom:j.generator,groups,table:t?t.id:null,updated:now(),by:who(),assignee:me()&&me().id,objective,migKey:pc.key,mig:{adoId:pc.adoId,status:pc.status,issues:pc.issues,company:pc.company,testUser:pc.testUser,at:isoNow()}};A.cases.push(c);created++}
    made.set(pc.key,{c,row:null});der.forEach(d=>made.set(d.key,{c,row:d.key}))}
  let nl=0;
  if(lists){const X=initExec(w);let XF=X.folders.find(f=>f.rsat);if(!XF){XF={id:'F'+xid(),name:'Migrated from RSAT',open:true,rsat:true};X.folders.push(XF)}
    for(const s of j.suites){const items=s.cases.map(k=>made.get(k)).filter(Boolean).map(m=>({id:m.c.id,input:m.row||'default',onFailure:'inherit'}));if(!items.length)continue;
      let L=X.lists.find(l=>l.rsatSuite===s.name);
      if(L){L.cases=items}else{L={id:'X'+xid(),name:s.name,folder:XF.id,cases:items,profile:'Regression',onFailure:'continue',config:xDefaults(),schedule:{mode:'off',at:'09:00'},preflight:{heal:false,impact:true},rsatSuite:s.name};X.lists.push(L)}
      nl++;xAudit(w,'Execution list from RSAT',`${s.name}: ${items.length} test cases`,L)}
    if(!X.sel&&X.lists.length)X.sel=(X.lists.find(l=>l.rsatSuite)||{}).id||null}
  if(made.size)A.selected=[...made.values()][0].c.id;
  log(w,`Imported from RSAT: ${created} new, ${updated} updated test cases, ${rows} data rows, ${nl} execution lists`);rmPending=null;xModal('');save();render();
  toast(`RSAT import: ${created} test case${created===1?'':'s'} added${updated?`, ${updated} updated`:''}${rows?`, ${rows} derived as data rows`:''}${nl?`, ${nl} execution list${nl===1?'':'s'} in Execute`:''}.`)}
function stepIssue(w,s){if(s.a==='Review')return 'Needs review: '+(s.mig&&s.mig.why||s.val||'decide this step');return stepIssueBase22(w,s)}
document.addEventListener('click',e=>{const a=e.target.closest('[data-act]');if(!a||!st||!st.session)return;const act=a.dataset.act;if(!/^rm-/.test(act))return;const w=W();if(!w)return;
  if(act==='rm-close'){rmPending=null;xModal('');return}
  if(act==='rm-mode'){rmPreview(w,a.dataset.v);return}
  if(act==='rm-go'){const lists=!!(document.getElementById('rmLists')||{}).checked;rmImport(w,a.dataset.v,lists)}},true);
