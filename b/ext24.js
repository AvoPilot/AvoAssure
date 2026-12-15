/* ===== ext24: Dynamics 365 engine (D365 edition) =====
   One deterministic engine inside the Knowledge Hub: standard knowledge, business rules,
   release impact and Fit Check. Same inputs always give the same results; every item
   carries its source and status; nothing proposed becomes active without approval. */
const D5_VERSION='2026.12.1';
const D5_EDITION_APPS=['d365fo','d365ce'];
function edAll(){return st.edition==='all'}
function avoEdition(e){st.edition=e==='all'?'all':'d365';save();render()}
function appsShown(){return edAll()?APPLIST:APPLIST.filter(a=>D5_EDITION_APPS.includes(a.id))}
function hubTabs24(t){if(edAll())return t;let n=0,tone='go';try{const I=d5Impact();n=I.rows.filter(r=>(r.label==='confirmed'&&!r.accepted)||r.label==='mapped'||r.label==='possible').length;tone=I.verdict[0]}catch(e){}
  return [['engine','layers','D365 engine'],['org','user','Organization'],['fit','target','Fit Check'],['impact','zap',`Release impact <span class="d5tb d5tb-${tone}" title="${n?n+' change'+(n===1?'':'s')+' to look at':'Ready'}">${n}</span>`],['records','folder','Projects & records']]}
const D5_TABS=['engine','org','fit','impact','records'];
const MSL='https://learn.microsoft.com/en-us/dynamics365/';
const D5_SRC={fo:['Dynamics 365 Finance and Supply Chain documentation',MSL+'supply-chain/'],fin:['Dynamics 365 Finance documentation',MSL+'finance/'],bpc:['Microsoft Business process catalog',MSL+'guidance/business-processes/overview'],sales:['Dynamics 365 Sales documentation',MSL+'sales/'],cs:['Dynamics 365 Customer Service documentation',MSL+'customer-service/']};

/* ---------- the engine pack: processes → steps → menu items → forms → tests ---------- */
const D5={modules:[{id:'fo',name:'Finance & Operations',app:'d365fo',mono:'F&O'},{id:'ce',name:'CRM / Customer Engagement',app:'d365ce',mono:'CE'}],
 processes:[
  {id:'O2C',module:'fo',name:'Order to cash',risk:'high',src:'bpc',steps:[
   {n:'Maintain customer',mi:'CustTableListPage',form:'All customers',fields:['Customer account','Customer group','Currency','Credit limit'],tests:['Create customer','Credit limit is respected'],src:'fo',risk:'med'},
   {n:'Create sales order',mi:'SalesTableListPage',form:'All sales orders',fields:['Customer account','Site','Warehouse','Item number','Quantity','Unit price'],tests:['Create sales order','Sales order with several lines'],src:'fo',risk:'high'},
   {n:'Confirm sales order',mi:'SalesTableListPage',form:'All sales orders',action:'Sell › Confirm sales order',fields:[],tests:['Confirm sales order'],src:'fo',risk:'high'},
   {n:'Post packing slip',mi:'SalesTableListPage',form:'All sales orders',action:'Pick and pack › Post packing slip',fields:[],tests:['Post packing slip'],src:'fo',risk:'high'},
   {n:'Post customer invoice',mi:'SalesTableListPage',form:'All sales orders',action:'Invoice › Invoice',fields:[],tests:['Post customer invoice'],src:'fin',risk:'high'},
   {n:'Record customer payment',mi:'LedgerJournalTable_CustPaym',form:'Customer payments',fields:['Customer account','Amount','Method of payment'],tests:['Record customer payment'],src:'fin',risk:'high'}]},
  {id:'P2P',module:'fo',name:'Procure to pay',risk:'high',src:'bpc',steps:[
   {n:'Maintain vendor',mi:'VendTableListPage',form:'All vendors',fields:['Vendor account','Vendor group','Currency'],tests:['Create vendor'],src:'fo',risk:'med'},
   {n:'Request purchase',mi:'PurchReqTableListPage',form:'Purchase requisitions',fields:['Name','Item number','Quantity'],tests:['Create purchase requisition'],src:'fo',risk:'med'},
   {n:'Create purchase order',mi:'PurchTableListPage',form:'All purchase orders',fields:['Vendor account','Site','Warehouse','Item number','Quantity'],tests:['Create purchase order'],src:'fo',risk:'high'},
   {n:'Approve and confirm purchase order',mi:'PurchTableListPage',form:'All purchase orders',action:'Purchase › Confirm',approvers:['Purchasing manager'],fields:[],tests:['Approve and confirm purchase order'],src:'fo',risk:'high'},
   {n:'Post product receipt',mi:'PurchTableListPage',form:'All purchase orders',action:'Receive › Product receipt',fields:[],tests:['Post product receipt'],src:'fo',risk:'high'},
   {n:'Post vendor invoice',mi:'',form:'Pending vendor invoices',fields:['Invoice number','Invoice date','Amount'],tests:['Post vendor invoice'],src:'fin',risk:'high'}]},
  {id:'R2R',module:'fo',name:'Record to report',risk:'high',src:'bpc',steps:[
   {n:'Enter general journal',mi:'LedgerJournalTable',form:'General journals',fields:['Name','Account type','Account','Debit','Credit','Offset account'],tests:['Enter general journal'],src:'fin',risk:'high'},
   {n:'Post general journal',mi:'LedgerJournalTable',form:'General journals',action:'Post',fields:[],tests:['Post general journal'],src:'fin',risk:'high'},
   {n:'Check financial dimensions',mi:'LedgerJournalTable',form:'General journals',fields:['Financial dimensions'],tests:['Financial dimensions on postings'],src:'fin',risk:'med'}]},
  {id:'L2O',module:'ce',name:'Lead to opportunity',risk:'med',src:'sales',steps:[
   {n:'Create lead',ent:'lead',form:'Leads',fields:['Topic','Name','Company'],tests:['Create lead'],src:'sales',risk:'med'},
   {n:'Qualify lead',ent:'lead',form:'Leads',action:'Qualify',fields:[],tests:['Qualify lead'],src:'sales',risk:'med'},
   {n:'Work opportunity',ent:'opportunity',form:'Opportunities',fields:['Topic','Estimated revenue','Close date'],tests:['Close opportunity as won'],src:'sales',risk:'med'}]},
  {id:'C2R',module:'ce',name:'Case to resolution',risk:'med',src:'cs',steps:[
   {n:'Create case',ent:'incident',form:'Cases',fields:['Case title','Customer','Priority'],tests:['Create case'],src:'cs',risk:'med'},
   {n:'Resolve case',ent:'incident',form:'Cases',action:'Resolve case',fields:['Resolution type'],tests:['Resolve case'],src:'cs',risk:'med'}]}]};
/* derived, deterministic ids: process code + two-digit number in order */
(function(){D5.processes.forEach(p=>{let k=0;p.steps.forEach((s,i)=>{s.id=p.id+'.'+(i+1);s.tests=s.tests.map(t=>({id:`${p.id}-${String(++k).padStart(2,'0')}`,name:t,step:s.id,proc:p.id,form:s.form}))})})})();
const d5Tests=()=>D5.processes.flatMap(p=>p.steps.flatMap(s=>s.tests));
const d5Proc=id=>D5.processes.find(p=>p.id===id);
const d5Step=id=>D5.processes.flatMap(p=>p.steps).find(s=>s.id===id);
const d5TestById=id=>d5Tests().find(t=>t.id===id);

/* ---------- state ---------- */
let d5Loaded=false;
function D5S(){st.d5=st.d5||{};const s=st.d5;s.modules=s.modules||['fo','ce'];s.rules=s.rules||[];s.feed=s.feed||[];s.layer=s.layer||{diffs:[]};s.know=s.know||{};s.impact=s.impact||{upd:'sample-a',run:null,accepted:{}};s.impact.reviewed=s.impact.reviewed||{};if(!d5Loaded){d5Loaded=true;if(s.ui&&s.ui.running){s.ui.running=null;if(s.ui.fitStep==='run')s.ui.fitStep=s.profile?'discover':'connect'}}s.ui=s.ui||{proc:'O2C',fitStep:'connect',conn:{name:'Avo demo sandbox (simulated)',url:'https://avo-demo-sandbox.simulated',type:'sandbox',le:'USMF'},draft:{}};return s}
function d5Feed(kind,text,src){const s=D5S();s.feed.unshift({at:new Date().toISOString(),kind,text,src:src||'',by:typeof who==='function'?who():''});if(s.feed.length>300)s.feed.length=300}
/* FNV-1a over a canonical JSON: same inputs, same fingerprint */
function d5Canon(v){if(Array.isArray(v))return '['+v.map(d5Canon).join(',')+']';if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+d5Canon(v[k])).join(',')+'}';return JSON.stringify(v)}
function d5Hash(v){const s=d5Canon(v);let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
const d5Inscope=()=>D5.processes.filter(p=>D5S().modules.includes(p.module));
const d5Status=s=>D5S().know[s.id]||'documented';
const D5ST={documented:['Documented','From Microsoft documentation, not yet proven on a system'],observed:['Observed','Seen in your system by discovery'],verified:['Verified','Proved by a passing run'],customised:['Customised','Differs from standard in your system; recorded in your layer'],suggested:['Suggested','Proposed, waiting for approval']};
const d5Pill=(k,t)=>`<span class="d5pill d5-${k}" title="${esc((D5ST[k]||[])[1]||'')}">${esc(t||(D5ST[k]||[k])[0])}</span>`;

/* ---------- the simulated sandbox (clearly labelled demo data) ---------- */
const D5_DEMO={id:'demo',name:'Avo demo sandbox (simulated)',version:'10.0 (simulated)',legalEntities:['USMF','USRT','DEMF'],
 featuresOn:['Credit management','Purchase order change management','Vendor invoice automation'],featuresOff:['Global inventory accounting'],
 numberSequences:{ok:46,missing:['Journal batch number (USRT)']},
 customisations:[{form:'All sales orders',kind:'required-field',field:'Sales channel'},{form:'All purchase orders',kind:'workflow-step',detail:'Extra approval by Category manager'},{form:'All customers',kind:'renamed',field:'Credit limit',now:'Credit ceiling'}],
 workflows:{poApproval:{threshold:25000,currency:'USD',approvers:['Purchasing manager','Category manager']}},
 /* master data found by discovery: what generated tests use */
 master:{customers:['US-001','US-002'],creditHold:'US-099',items:['1000'],vendors:['US-101'],site:'1',stock:{'1000':{'13':0,'11':240}},salesChannels:['Online','Retail'],accounts:['110110','601100'],dimensions:['001-022'],ceAccount:'Avo test account'},
 /* what the simulated system answers when each library test runs; anything not listed passes */
 answers:{'O2C-03':"Field 'Sales channel' must be filled in.",'O2C-04':"Field 'Sales channel' must be filled in.",'O2C-02':"Control 'Credit limit' was not found on the form.",'O2C-06':'There is not enough inventory on hand for item 1000 in warehouse 13.',
  'P2P-04':'The purchase order is in review. Approval by Category manager is pending.','P2P-06':'You do not have access to the menu item Pending vendor invoices.','R2R-02':'Number sequence for Journal batch number is not set up.','L2O-02':'Element did not become ready within 30 seconds: grid row 1.'}};
/* classification rules, applied in order; first match wins */
const D5_RULES=[
 {id:'C1',re:/^Field '([^']+)' must be filled in\./,why:(m,t)=>d5Baseline(t).includes(m[1])?'data':'custom',text:'“Field … must be filled in”: a standard field means missing test data; a field the standard form doesn’t have means a customisation'},
 {id:'C2',re:/^Control '([^']+)' was not found on the form\./,why:()=> 'custom',text:'A standard control is missing or renamed: customisation'},
 {id:'C3',re:/Approval by (.+) is pending\./,why:(m,t)=>(d5Step(t.step).approvers||[]).includes(m[1])?'data':'custom',text:'An approver the standard workflow doesn’t have: customised workflow'},
 {id:'C4',re:/not enough inventory|no on-hand|does not exist|not found in/i,why:()=> 'data',text:'Missing stock or master data: test data'},
 {id:'C5',re:/Number sequence .* is not set up|posting profile|parameter/i,why:()=> 'config',text:'Setup gap reported by D365: configuration'},
 {id:'C6',re:/do not have access|insufficient permissions|security role/i,why:()=> 'blocked',text:'Missing security role or permission: blocked'}];
const D5_CAUSE={ok:['Works as-is','d5c-ok'],data:['Needs data','d5c-data'],config:['Needs configuration','d5c-config'],custom:['Customised','d5c-custom'],blocked:['Blocked','d5c-blocked'],avo:['Avo to fix','d5c-avo']};
function d5Baseline(t){const s=d5Step(t.step);return s?s.fields:[]}
function d5Classify(t,msg){if(!msg)return {cause:'ok',rule:null};for(const r of D5_RULES){const m=msg.match(r.re);if(m)return {cause:r.why(m,t),rule:r.id}}return {cause:'avo',rule:null}}
function d5FitRun(profile,modules){const tests=d5Tests().filter(t=>modules.includes(d5Proc(t.proc).module));
  const results=tests.map(t=>{const msg=profile.answers[t.id]||'';const c=d5Classify(t,msg);return {id:t.id,name:t.name,proc:t.proc,step:t.step,form:t.form,msg,cause:c.cause,rule:c.rule}});
  const count=k=>results.filter(r=>r.cause===k).length;const {at,...stable}=profile;const fp=d5Hash({engine:D5_VERSION,profile:stable,modules:[...modules].sort()});
  return {at:new Date().toISOString(),engine:D5_VERSION,env:profile.name,modules:[...modules],results,counts:Object.fromEntries(Object.keys(D5_CAUSE).map(k=>[k,count(k)])),fp,customisations:profile.customisations.filter(c=>d5Inscope().some(p=>p.steps.some(s=>s.form===c.form)))}}

/* ---------- business rules: text → structured rule → boundary checks ---------- */
/* subject → [pattern, name, step that approves/posts it, step that creates it] */
const D5_SUBJ=[[/purchase orders?/i,'Purchase order','P2P.4','P2P.3'],[/sales orders?/i,'Sales order','O2C.3','O2C.2'],[/vendor invoices?/i,'Vendor invoice','P2P.6','P2P.6'],[/customer payments?/i,'Customer payment','O2C.6','O2C.6'],[/(general )?journals?/i,'General journal','R2R.2','R2R.1'],[/customers?/i,'Customer','O2C.1','O2C.1'],[/vendors?/i,'Vendor','P2P.1','P2P.1']];
function d5Money(txt){const m=txt.match(/(USD|EUR|GBP|INR|\$|€|£)?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|thousand)?\s?(USD|EUR|GBP|INR)?/i);if(!m)return null;let v=parseFloat(m[2].replace(/,/g,''));if(m[3])v*=1000;const cur={'$':'USD','€':'EUR','£':'GBP'}[m[1]]||(m[1]||m[4]||'USD').toUpperCase();return {v,cur}}
function d5Parse(sentence){const s=sentence.trim().replace(/\s+/g,' ');if(s.length<12)return null;const subj=D5_SUBJ.find(x=>x[0].test(s));if(!subj)return null;let m;
  if((m=s.match(/(above|over|greater than|more than|exceeding|higher than)\s+([^,;]*?\d[\d,.]*\s?(?:k|thousand)?\s?(?:USD|EUR|GBP|INR)?)\s+(?:must|need|needs|require|requires|have to)\b.*?approv\w*(?:\s+(?:by|from)\s+(?:an?|the)?\s*([A-Za-z ]+?))?(?:\s+before\s+([a-z ]+?))?[.;]?$/i))){const money=d5Money(m[2]);if(!money)return null;
    return {kind:'threshold',subject:subj[1],step:subj[2],field:'Total amount',op:'>',value:money.v,currency:money.cur,approver:(m[3]||'an approver').trim().replace(/\b\w/g,c=>c.toUpperCase()),before:(m[4]||'confirmation').trim()}}
  if((m=s.match(/must not be (confirmed|posted|invoiced|released|approved) (?:when|if|for) (.+?)[.;]?$/i)))return {kind:'block',subject:subj[1],step:subj[2],action:m[1].toLowerCase(),condition:m[2].trim()};
  if((m=s.match(/^(?:the )?([A-Za-z ]+?) (?:is|are) (?:required|mandatory) (?:on|for) /i)))return {kind:'required',subject:subj[1],step:subj[3],field:m[1].trim().replace(/^\w/,c=>c.toUpperCase())};
  return null}
function d5Statement(r){return r.kind==='threshold'?`${r.subject}s above ${d5Fmt(r.value,r.currency)} need approval by ${r.approver} before ${r.before}.`:r.kind==='block'?`${r.subject}s must not be ${r.action} when ${r.condition}.`:`${r.field} is required on every ${r.subject.toLowerCase()}.`}
function d5Fmt(v,c){return `${Number(v).toLocaleString('en-US',{minimumFractionDigits:v%1?2:0,maximumFractionDigits:2})} ${c||''}`.trim()}
function d5Checks(r){if(r.kind==='threshold'){const lo=r.value,hi=Math.round((r.value+0.01)*100)/100;return [{input:`Total ${d5Fmt(lo,r.currency)}`,expect:`${r.before.replace(/^\w/,c=>c.toUpperCase())} allowed without extra approval`},{input:`Total ${d5Fmt(hi,r.currency)}`,expect:`${r.before.replace(/^\w/,c=>c.toUpperCase())} blocked until ${r.approver} approves`}]}
  if(r.kind==='block'){const neg=/\b(is|are|has|have)\b/.test(r.condition)?r.condition.replace(/\b(is|are)\b/,'$1 not').replace(/\b(has|have)\b/,'$1 no'):`not (${r.condition})`;return [{input:`When ${r.condition}`,expect:`${r.subject} cannot be ${r.action}`},{input:`When ${neg}`,expect:`${r.subject} can be ${r.action}`}]}
  return [{input:`${r.field} left empty`,expect:`${r.subject} cannot be saved`},{input:`${r.field} filled in`,expect:`${r.subject} saves`}]}
function d5Conflicts(rule){return D5S().rules.filter(o=>o.id!==rule.id&&o.status!=='retired'&&o.kind===rule.kind&&o.subject===rule.subject&&o.kind==='threshold'&&(o.value!==rule.value||o.currency!==rule.currency))}
function d5ConfigGap(rule){const pr=D5S().profile;if(!pr||rule.kind!=='threshold'||rule.subject!=='Purchase order')return null;const w=pr.workflows&&pr.workflows.poApproval;if(!w)return null;if(w.threshold!==rule.value||w.currency!==rule.currency)return `Your D365 approval workflow starts at ${d5Fmt(w.threshold,w.currency)}; this rule says ${d5Fmt(rule.value,rule.currency)}.`;return null}
function d5AddRules(text,source){const s=D5S();const parts=text.replace(/\r/g,'').split(/(?<=[.;])\s+|\n+/).map(x=>x.trim()).filter(Boolean);let added=0,skipped=[];
  parts.forEach(sent=>{const r=d5Parse(sent);if(!r){if(sent.length>25)skipped.push(sent);return}const key=d5Hash({k:r.kind,s:r.subject,f:r.field||'',v:r.value||'',c:r.currency||'',a:r.action||'',cond:r.condition||''});if(s.rules.some(x=>x.key===key))return;
    s.rules.push({...r,id:'BR-'+String(s.rules.length+1).padStart(3,'0'),key,quote:sent,source:source||'Pasted text',owner:'',status:'draft',version:1,created:new Date().toISOString()});added++});
  if(added)d5Feed('Rules',`${added} rule${added>1?'s':''} proposed from ${source||'pasted text'}, waiting for approval`,source||'Pasted text');return {added,skipped}}

/* ---------- release impact (sample update, labelled as demo content) ---------- */
const D5_UPDATES=[{id:'sample-a',name:'Sample service update A',note:'Illustrative items that show how impact analysis works. Not Microsoft release notes: in production these come from Microsoft’s “what’s new or changed” and deprecated-features lists for each update.',
 items:[{id:'A1',module:'fo',type:'Changed',title:'Sales order header: new validation on requested ship date',forms:['All sales orders'],change:'Requested ship date earlier than today is now refused on save.'},
  {id:'A2',module:'fo',type:'Changed',title:'Purchase order confirmation: workflow status check updated',forms:['All purchase orders'],change:''},
  {id:'A3',module:'fo',type:'Switched on by default',title:'Vendor invoice automation becomes mandatory',feature:'Vendor invoice automation',forms:['Pending vendor invoices'],change:'Invoices matching a product receipt now post automatically.'},
  {id:'A4',module:'fo',type:'Deprecated',title:'Global inventory accounting preview is deprecated',feature:'Global inventory accounting',forms:[],change:''},
  {id:'A5',module:'fo',type:'New',title:'New workspace for customer credit and collections',forms:[],keywords:['customer payment','credit limit'],change:''},
  {id:'A6',module:'ce',type:'Changed',title:'Lead qualification dialog layout updated',forms:['Leads'],change:''},
  {id:'A7',module:'fo',type:'Changed',title:'General journal lines: financial dimension defaulting changed',forms:['General journals'],change:'Dimensions now default from the main account before the offset account.'}]}];
const D5_IMP={confirmed:['Confirmed change','d5i-conf'],checked:['Checked: no change','d5i-ok'],mapped:['Mapped: run to confirm','d5i-map'],possible:['Possible: needs review','d5i-pos'],none:['Not affected','d5i-none']};
function d5Profile(){return D5S().profile||null}
function d5Impact(){const s=D5S();const upd=d5Updates().find(u=>u.id===s.impact.upd)||D5_UPDATES[0];const prof=d5Profile()||{featuresOn:[],name:'Standard profile (no discovery yet)'};const inScope=d5Inscope();const tests=inScope.flatMap(p=>p.steps.flatMap(st=>st.tests));
  const run=s.impact.run&&s.impact.run.upd===upd.id?s.impact.run:null;
  const rows=upd.items.map(it=>{let label,reason='',hit=[];
    if(!s.modules.includes(it.module)){label='none';reason='Module not in your scope'}
    else if(it.feature&&!prof.featuresOn.includes(it.feature)){label='none';reason=(d5Profile()&&prof.featuresKnown!==false)?`Feature “${it.feature}” is not switched on in your system`:`Feature “${it.feature}”: run discovery to know if you use it`;if(!(d5Profile()&&prof.featuresKnown!==false))label='possible'}
    else if(it.forms.length&&(hit=tests.filter(t=>it.forms.includes(t.form))).length){label='mapped';reason=`Touches ${it.forms.join(', ')}`}
    else if((it.keywords||[]).length){const steps=inScope.flatMap(p=>p.steps);const k=it.keywords.find(k=>steps.some(st=>(st.n+' '+st.fields.join(' ')).toLowerCase().includes(k)));if(k){label='possible';reason=`Keyword “${k}” matches your process steps; no reviewed mapping yet`}else{label='none';reason='Touches nothing in your scope'}}
    else{label='none';reason='Touches nothing in your scope'}
    if(label==='possible'&&s.impact.reviewed[upd.id+':'+it.id]){label='none';reason='Reviewed: '+s.impact.reviewed[upd.id+':'+it.id]}
    if(label==='mapped'&&run){const r=run.items[it.id];if(r){label=r.changed?'confirmed':'checked';reason=r.changed?(it.change||r.why||'Affected tests failed on the updated sandbox'):'Affected tests passed on the updated sandbox'}}
    return {it,label,reason,tests:hit,accepted:!!s.impact.accepted[upd.id+':'+it.id]}});
  const n=k=>rows.filter(r=>r.label===k).length;const open=rows.filter(r=>r.label==='confirmed'&&!r.accepted);
  const verdict=open.some(r=>r.tests.some(t=>d5Step(t.step).risk==='high'))?['nogo','Not ready','Confirmed changes on high-risk steps are not resolved yet.']:(n('mapped')||n('possible')||open.length)?['review','Ready after review',`${n('mapped')} mapped item${n('mapped')===1?'':'s'} to run and ${n('possible')} to review.`]:['go','Ready','Every affected test was run on the updated sandbox and all changes are accepted.'];
  return {upd,rows,n,verdict,profile:prof,fp:d5Hash({engine:D5_VERSION,upd:upd.id,modules:[...s.modules].sort(),features:[...(prof.featuresOn||[])].sort(),run:run?run.items:null})}}

/* ---------- views ---------- */
function viewHub(){const s=D5S();if(edAll())return viewHubPacks24();
  const legacy={standard:['engine'],rules:['org','rules'],feed:['records','feed'],project:['records','project'],specs:['records','specs']}[st.hubTab||'standard'];
  if(legacy){st.hubTab=legacy[0];if(legacy[0]==='org')s.ui.orgSub=legacy[1];if(legacy[0]==='records')s.ui.recSub=legacy[1]}
  if(!D5_TABS.includes(st.hubTab))st.hubTab='engine';
  const full=viewHubBase().replace(/<span class="chip"><span class="pulse"><\/span> Learning continuously<\/span>/,d5Chip());const head=full.slice(0,full.indexOf('</nav>')+6);
  const sub=(key,cur,opts)=>`<nav class="d5subnav">${opts.map(([k,ic,l])=>`<button class="${cur===k?'on':''}" data-act="d5-sub" data-k="${key}" data-v="${k}">${ico(ic,14)} ${l}</button>`).join('')}</nav>`;
  let body;
  if(st.hubTab==='org'){const k=s.ui.orgSub||'rules';body=sub('orgSub',k,[['rules','shield',`Business rules <span class="d5tc">${s.rules.filter(r=>r.status==='active').length}</span>`],['know','book','Company knowledge']])+(k==='rules'?d5RulesView():d5BaseBody('org'))}
  else if(st.hubTab==='records'){const k=s.ui.recSub||'project';body=sub('recSub',k,[['project','grid','Projects'],['specs','docs','Specs library'],['feed','clock','Change feed']])+(k==='feed'?d5FeedView():d5BaseBody(k))}
  else body={engine:d5Engine,impact:d5ImpactView,fit:d5FitView}[st.hubTab]();
  return head+`<div class="d5wrap">${body}</div>`}
function d5BaseBody(tab){const keep=st.hubTab;st.hubTab=tab;let h;try{h=viewHubPacks24()}finally{st.hubTab=keep}const i=h.indexOf('</nav>');return `<div class="d5base">${h.slice(i+6)}</div>`}
function d5Chip(){return `<span class="chip">${ico('layers',13)} Dynamics 365 engine ${D5_VERSION}</span><span class="chip">${ico('check',13)} Deterministic: same inputs, same results</span>`}
function d5Kpi(n,l,sub){return `<div class="d5kpi"><b>${n}</b><span>${esc(l)}</span>${sub?`<small>${esc(sub)}</small>`:''}</div>`}
function d5Engine(){const s=D5S();const procs=d5Inscope();const steps=procs.flatMap(p=>p.steps);const tests=steps.flatMap(x=>x.tests);
  const ver=steps.filter(x=>d5Status(x)==='verified').length;const cust=steps.filter(x=>d5Status(x)==='customised').length;const proven=ver+cust;const pct=steps.length?Math.round(proven/steps.length*100):0;
  const active=s.rules.filter(r=>r.status==='active').length;const drafts=s.rules.filter(r=>r.status==='draft').length;const I=d5Impact();const v=I.verdict;
  const sel=procs.find(p=>p.id===s.ui.proc)||procs[0];
  const tile=(tab,ic,n,l,sub,tone)=>`<button class="d5out ${tone||''}" data-act="d5-goto" data-v="${tab}"><span class="d5oic">${ico(ic,18)}</span><b>${n}</b><span class="d5ol">${esc(l)}</span><small>${esc(sub)}</small></button>`;
  return `<section class="panel d5exec"><div class="grow"><span class="d5eyebrow">Dynamics 365 engine · ${D5_VERSION}</span><h2>Your Dynamics 365 testing at a glance</h2>
     <p class="faint">Ready-made processes and tests for Dynamics 365, checked against your own system and your own policies.</p>
     <div class="d5mods">${D5.modules.map(m=>`<label class="d5mod ${s.modules.includes(m.id)?'on':''}"><input type="checkbox" data-d5="mod" value="${m.id}" ${s.modules.includes(m.id)?'checked':''}><b>${esc(m.mono)}</b><span>${esc(m.name)}</span></label>`).join('')}</div></div>
    <div class="d5ringwrap"><div class="d5ring" style="--p:${pct}"><div><b>${pct}%</b><span>proven on<br>your system</span></div></div></div></section>
   <div class="d5outs">${tile('engine','layers',procs.length,'Business processes covered',`${steps.length} steps · ${tests.length} ready-made tests`)}${tile('fit','target',`${proven}<em>/${steps.length}</em>`,'Steps proven on your system',s.profile?`${ver} verified · ${cust} customised`:'Run a Fit Check to start',proven?'ok':'')}${tile('rules','shield',active,'Policies protected',drafts?`${drafts} waiting for approval`:active?'checked in every test':'None yet',active?'ok':'')}${tile('impact','zap',esc(v[1]),'Next update',I.upd.name,v[0]==='go'?'ok':v[0]==='nogo'?'bad':'warn')}</div>
   <section class="panel"><div class="between"><h2>Business processes</h2><span class="faint xs">Pick a process to see its steps</span></div>
    <div class="d5pgrid">${procs.map(p=>{const pst=p.steps;const pr=pst.filter(x=>['verified','customised'].includes(d5Status(x))).length;const pp=Math.round(pr/pst.length*100);
      return `<button class="d5pcard ${p===sel?'on':''}" data-act="d5-proc" data-v="${p.id}"><div class="between"><span class="d5pc">${p.id}</span><span class="d5risk d5r-${p.risk}">${p.risk==='high'?'High risk':'Medium risk'}</span></div><b>${esc(p.name)}</b><small>${esc(D5.modules.find(m=>m.id===p.module).name)}</small><div class="d5mini"><i style="width:${pp}%"></i></div><small>${pr} of ${pst.length} steps proven · ${pst.reduce((a,x)=>a+x.tests.length,0)} tests</small></button>`}).join('')||'<p class="faint sm">Pick at least one module above.</p>'}</div></section>
   ${sel?d5ProcDetail(sel):''}
   <details class="panel d5how"><summary><b>How Avo decides what’s true</b><span class="faint xs">When sources disagree, the higher one wins and the difference is shown</span></summary>
     <ol class="d5truth"><li><b>Observed</b><span>in your system</span></li><li><b>Approved</b><span>by your business owners</span></li><li><b>Verified</b><span>by a passing run</span></li><li><b>Documented</b><span>by Microsoft</span></li><li><b>Suggested</b><span>never active until approved</span></li></ol>
     <p class="faint xs">Tests run as scripts on stable D365 control names, so the same inputs always give the same result. AI never decides whether a test passes.</p></details>`}
function d5ProcDetail(p){const src=D5_SRC[p.src];const diffs=D5S().layer.diffs;const tech=!!D5S().ui.tech;
  return `<section class="panel d5proc"><div class="between"><div><h2>${esc(p.name)}</h2><span class="faint xs">${p.steps.length} steps · structure from <a href="${src[1]}" target="_blank" rel="noopener">${esc(src[0])}</a></span></div>
    <label class="d5tech"><input type="checkbox" data-d5="tech" ${tech?'checked':''}> Show technical details</label></div>
   <div class="d5chain">${p.steps.map((x,i)=>{const k=d5Status(x);const d=diffs.filter(df=>df.form===x.form);const s2=D5_SRC[x.src];
     return `<div class="d5step"><div class="d5sn ${['verified','customised'].includes(k)?'done':''}">${['verified'].includes(k)?ico('check',12):i+1}</div><div class="grow"><div class="between"><b>${esc(x.n)}</b><span class="row">${x.tests.length?`<span class="faint xs">${x.tests.length} test${x.tests.length>1?'s':''}</span>`:''}${d5Pill(k)}</span></div>
       ${d.length?`<div class="d5diff">${ico('alert',13)} In your system: ${d.map(df=>esc(d5DiffText(df))).join('; ')}</div>`:''}
       ${tech?`<div class="d5meta"><span>${ico('grid',12)} ${x.mi?`<code>${esc(x.mi)}</code>`:x.ent?`<code>${esc(x.ent)}</code> table`:'<i>menu item confirmed by discovery</i>'}</span><span>${ico('file',12)} ${esc(x.form)}${x.action?` › ${esc(x.action)}`:''}</span><span>${ico('book',12)} <a href="${s2[1]}" target="_blank" rel="noopener">${esc(s2[0].replace('Dynamics 365 ',''))}</a></span></div>
       ${x.fields.length?`<div class="d5fields">${x.fields.map(f=>`<span>${esc(f)}</span>`).join('')}</div>`:''}
       <div class="d5tests">${x.tests.map(t=>`<span class="d5t">${esc(t.id)} · ${esc(t.name)}</span>`).join('')}</div>`:''}</div></div>`}).join('')}</div></section>`}
function d5DiffText(c){return c.kind==='missing-control'?`“${c.field}” isn’t on the form`:c.kind==='required-field'?`extra required field “${c.field}”`:c.kind==='renamed'?`“${c.field}” is now “${c.now}”`:c.kind==='workflow-step'?c.detail:c.detail||c.kind}

function d5RulesView(){const s=D5S();const d=s.ui.draft||{};const rules=s.rules;const by=k=>rules.filter(r=>r.status===k);
  return `<section class="panel"><div class="between"><h2>Add business rules</h2><span class="faint xs">Rules are read by fixed patterns, never guessed. Each one stays a draft until its owner approves it.</span></div>
    <textarea class="field d5ta" id="d5RuleText" placeholder="Paste policy text, for example: Purchase orders above 50,000 USD need approval by a finance manager before confirmation.">${esc(d.text||'')}</textarea>
    <div class="between"><div class="row"><input class="field d5src" id="d5RuleSrc" placeholder="Source, e.g. Procurement policy v3.2 §4.1" value="${esc(d.src||'')}"><button class="btn sm" data-act="d5-rule-sample">Use sample policy</button></div><button class="btn pri" data-act="d5-rule-read">${ico('spark',15)} Read rules</button></div>
    ${s.ui.skipped&&s.ui.skipped.length?`<div class="d5note">${ico('alert',14)} <span>${s.ui.skipped.length} sentence${s.ui.skipped.length>1?'s':''} didn’t match a rule pattern and ${s.ui.skipped.length>1?'were':'was'} left out: <i>${esc(s.ui.skipped.slice(0,2).join(' · '))}</i></span></div>`:''}</section>
   <div class="d5kpis">${d5Kpi(by('draft').length,'Drafts','waiting for approval')}${d5Kpi(by('active').length,'Active rules')}${d5Kpi(by('active').reduce((a,r)=>a+d5Checks(r).length,0),'Checks generated','inside tests')}${d5Kpi(rules.filter(r=>r.status!=='retired'&&(d5Conflicts(r).length||d5ConfigGap(r))).length,'Need attention','conflicts or config gaps')}</div>
   ${rules.length?rules.slice().reverse().map(d5RuleCard).join(''):`<section class="panel d5empty">${ico('shield',26)}<p class="faint">No business rules yet. Paste a policy above, or use the sample.</p></section>`}`}
function d5RuleCard(r){const conf=d5Conflicts(r);const gap=d5ConfigGap(r);const step=d5Step(r.step);const t=step?step.tests[0]:null;
  return `<section class="panel d5rule" data-rid="${r.id}"><div class="between"><div class="row"><code class="d5rid">${esc(r.id)}</code><span class="d5rs d5rs-${r.status}">${r.status==='draft'?'Draft':r.status==='active'?'Active':'Retired'}</span><span class="faint xs">v${r.version}</span></div>
     <div class="row">${r.status==='draft'?`<input class="field d5own" data-d5="owner" data-v="${r.id}" placeholder="Owner, e.g. Head of Procurement" value="${esc(r.owner||'')}"><button class="btn sm pri" data-act="d5-rule-approve" data-v="${r.id}">${ico('check',14)} Approve</button><button class="btn sm" data-act="d5-rule-drop" data-v="${r.id}">Discard</button>`:r.status==='active'?`<button class="btn sm" data-act="d5-rule-retire" data-v="${r.id}">Retire</button>`:''}</div></div>
    <p class="d5stmt">${esc(d5Statement(r))}</p>
    <div class="d5rgrid"><div><span>Applies to</span>${esc(r.subject)} · ${step?esc(step.n):''}</div><div><span>Source</span>${esc(r.source)}</div><div><span>Owner</span>${esc(r.owner||'Not set')}</div><div><span>Approved</span>${r.approvedBy?esc(r.approvedBy):'—'}</div></div>
    <blockquote class="d5q">“${esc(r.quote)}”</blockquote>
    ${conf.length?`<div class="d5warn">${ico('alert',14)} Conflicts with ${conf.map(c=>`<code>${esc(c.id)}</code> (${esc(d5Fmt(c.value,c.currency))})`).join(', ')}. Resolve before both are active.</div>`:''}
    ${gap?`<div class="d5warn">${ico('alert',14)} Configuration differs: ${esc(gap)}</div>`:''}
    <div class="d5checks"><div class="sidelabel">Checks generated${t?` · added to ${esc(t.id)} ${esc(t.name)}`:''}</div>${d5Checks(r).map((c,i)=>`<div class="d5chk"><span class="d5cn">${i+1}</span><span class="grow">${esc(c.input)}</span><span class="d5arrow">→</span><span class="grow">${esc(c.expect)}</span></div>`).join('')}</div></section>`}

function d5FitView(){return `<div class="d5intro"><b>Prebuilt D365 libraries, customised to your environment.</b> <span class="faint">Connect your sandbox, see what fits, and build test cases that run on your system.</span></div>`+d5FitViewBase()}
function d5FitViewBase(){const s=D5S();const steps=[['connect','Connect'],['discover','Discover'],['run','Run'],['report','Report']];const cur=s.ui.fitStep;const idx=steps.findIndex(x=>x[0]===cur);
  const nav=`<nav class="d5steps">${steps.map(([k,l],i)=>`<span class="d5stp ${i===idx?'on':''} ${i<idx?'done':''}"><i>${i<idx?ico('check',12):i+1}</i>${l}</span>`).join('<b class="d5sep"></b>')}</nav>`;
  const body={connect:d5FitConnect,discover:d5FitDiscover,run:d5FitRunView,report:d5FitReport}[cur]();return nav+body}
function d5FitConnectDemo(){const c=D5S().ui.conn;const err=D5S().ui.connErr;
  return `<section class="panel"><h2>Connect a D365 environment</h2><p class="faint sm">The Fit Check reads your system, runs the standard library for the modules in scope and shows what works as-is and what differs. It runs only on sandbox or UAT systems: tests create and post documents.</p>
   <div class="d5form"><label><span>Environment name</span><input class="field" data-d5="conn" data-v="name" value="${esc(c.name)}"></label><label><span>URL</span><input class="field" data-d5="conn" data-v="url" value="${esc(c.url)}"></label>
    <label><span>Environment type</span><select class="field" data-d5="conn" data-v="type">${[['sandbox','Sandbox'],['uat','UAT'],['production','Production']].map(([v,l])=>`<option value="${v}" ${c.type===v?'selected':''}>${l}</option>`).join('')}</select></label><label><span>Legal entity</span><input class="field" data-d5="conn" data-v="le" value="${esc(c.le)}"></label></div>
   ${err?`<div class="d5warn">${ico('alert',14)} ${esc(err)}</div>`:''}
   <div class="d5note">${ico('shield',14)} <span>This build runs the Fit Check on the Avo demo sandbox, a simulated D365 system with known customisations. Live discovery of your own sandbox uses the Avo agent inside your network; credentials stay in your vault.</span></div>
   <div class="row end"><button class="btn pri" data-act="d5-fit-connect">${ico('arrow',15)} Discover the system</button></div></section>`}
function d5FitDiscoverDemo(){const p=D5S().profile;if(!p)return d5FitConnect();
  return `<section class="panel"><div class="between"><h2>${esc(p.name)}</h2>${d5Pill('observed','Discovered')}</div>
   <div class="d5kpis">${d5Kpi(esc(p.version),'D365 version')}${d5Kpi(p.legalEntities.length,'Legal entities',p.legalEntities.join(', '))}${d5Kpi(p.featuresOn.length,'Features switched on')}${d5Kpi(p.numberSequences.ok,'Number sequences',`${p.numberSequences.missing.length} missing`)}${d5Kpi(p.customisations.length,'Forms differ from standard')}</div>
   <div class="d5two"><div><div class="sidelabel">Features switched on</div>${p.featuresOn.map(f=>`<div class="d5li">${ico('check',13)} ${esc(f)}</div>`).join('')}</div><div><div class="sidelabel">Differences from standard found</div>${p.customisations.map(c=>`<div class="d5li">${ico('alert',13)} ${esc(c.form)}: ${esc(d5DiffText(c))}</div>`).join('')}</div></div>
   <div class="row end"><button class="btn" data-act="d5-fit-back">Back</button><button class="btn pri" data-act="d5-fit-run">${ico('target',15)} Run the standard library (${d5Tests().filter(t=>D5S().modules.includes(d5Proc(t.proc).module)).length} tests)</button></div></section>`}
function d5FitRunViewDemo(){const r=D5S().ui.running;const all=r?r.results:[];const done=r?r.done:0;
  return `<section class="panel"><div class="between"><h2>Running the standard library</h2><span class="faint sm">${done} of ${all.length}</span></div><div class="d5bar"><i style="width:${all.length?Math.round(done/all.length*100):0}%"></i></div>
   <div class="d5live">${all.slice(0,done).reverse().slice(0,8).map(x=>`<div class="d5lr"><span class="d5cause ${D5_CAUSE[x.cause][1]}">${D5_CAUSE[x.cause][0]}</span><b>${esc(x.id)}</b><span class="grow">${esc(x.name)}</span></div>`).join('')}</div></section>`}
function d5FitReportBase(){const s=D5S();const f=s.fit;if(!f)return d5FitConnect();const tot=f.results.length;const ok=f.counts.ok;const pct=tot?Math.round(ok/tot*100):0;
  const seg=Object.keys(D5_CAUSE).filter(k=>f.counts[k]).map(k=>`<i class="${D5_CAUSE[k][1]}" style="flex:${f.counts[k]}" title="${D5_CAUSE[k][0]}: ${f.counts[k]}"></i>`).join('');
  const procs=[...new Set(f.results.map(r=>r.proc))];
  return `<section class="panel d5fit"><div class="between"><div><h2>Fit report: ${esc(f.env)}</h2><span class="faint xs">Engine ${esc(f.engine)} · modules ${esc(f.modules.map(m=>D5.modules.find(x=>x.id===m).mono).join(', '))} · inputs fingerprint <code>${esc(f.fp)}</code></span></div><div class="d5big"><b>${pct}%</b><span>works as-is</span></div></div>
    <div class="d5stack">${seg}</div><div class="d5legend">${Object.keys(D5_CAUSE).map(k=>`<span><i class="${D5_CAUSE[k][1]}"></i>${D5_CAUSE[k][0]} <b>${f.counts[k]}</b></span>`).join('')}</div></section>
   <section class="panel"><h2>What this means</h2><div class="d5mean">${[['ok',`${f.counts.ok} test${f.counts.ok===1?'':'s'} can run today without changes.`],['custom',`${f.counts.custom} differ because of your customisations; Avo adapts them in your layer.`],['data',`${f.counts.data+f.counts.config} need test data or setup from your team.`],['blocked',`${f.counts.blocked} ${f.counts.blocked===1?'is':'are'} blocked by missing access for the test user.`],['avo',`${f.counts.avo} ${f.counts.avo===1?'is':'are'} Avo’s to fix, not your system.`]].filter(([k])=>k==='data'?f.counts.data+f.counts.config:f.counts[k]).map(([k,t])=>`<div><i class="${D5_CAUSE[k][1]}"></i>${esc(t)}</div>`).join('')}</div></section>
   <section class="panel"><h2>By process</h2><table class="d5tbl"><thead><tr><th>Process</th><th>Tests</th>${Object.keys(D5_CAUSE).map(k=>`<th>${D5_CAUSE[k][0]}</th>`).join('')}</tr></thead><tbody>${procs.map(pid=>{const rs=f.results.filter(r=>r.proc===pid);return `<tr><td><b>${esc(d5Proc(pid).name)}</b></td><td>${rs.length}</td>${Object.keys(D5_CAUSE).map(k=>{const n=rs.filter(r=>r.cause===k).length;return `<td>${n||'<span class="faint">–</span>'}</td>`}).join('')}</tr>`}).join('')}</tbody></table></section>
   <details class="panel d5det2"><summary><b>Every result, with the reason</b><span class="faint xs">${f.results.length-ok} to look at · classified by fixed rules</span></summary>
    ${f.results.filter(r=>r.cause!=='ok').map(r=>`<div class="d5res"><span class="d5cause ${D5_CAUSE[r.cause][1]}">${D5_CAUSE[r.cause][0]}</span><div class="grow"><b>${esc(r.id)} · ${esc(r.name)}</b><div class="d5msg">D365 said: “${esc(r.msg)}”</div><div class="faint xs">${r.rule?`Rule ${esc(r.rule)}: ${esc(D5_RULES.find(x=>x.id===r.rule).text)}`:'No classification rule matches: treated as an Avo issue, not your system'}</div></div></div>`).join('')}
    <div class="d5li d5okline">${ico('check',13)} ${ok} test${ok===1?'':'s'} work as-is: ${f.results.filter(r=>r.cause==='ok').map(r=>esc(r.id)).join(', ')}</div></details>
   <section class="panel"><div class="between"><h2>Customisations to record in your layer</h2><span class="faint xs">Stored as differences from the standard tests, never overwritten by engine updates</span></div>
    ${f.customisations.map(c=>`<div class="d5li">${ico('alert',13)} <b>${esc(c.form)}</b>: ${esc(d5DiffText(c))}</div>`).join('')}
    <div class="row end"><button class="btn" data-act="d5-fit-again">Run again</button>${s.ui.accepted===f.fp?`<span class="d5ok">${ico('check',14)} Recorded in your layer</span>`:`<button class="btn pri" data-act="d5-fit-accept">${ico('check',15)} Accept into my layer</button>`}</div></section>`}

const D5_PLAIN={confirmed:['Changes confirmed','d5i-conf','The update changes how this works in your system'],checked:['No change found','d5i-ok','Your tests passed on the updated sandbox'],mapped:['To check','d5i-map','It touches screens your tests use; run them to confirm'],possible:['Please review','d5i-pos','It may touch your processes; a person decides'],none:['Not relevant to you','d5i-none','It touches nothing you use']};
function d5ImpactViewBase(){const s=D5S();const I=d5Impact();const v=I.verdict;const tech=!!s.ui.itech;const procs=d5Inscope();
  const procOf=r=>[...new Set(r.tests.map(t=>t.proc))];const order=['confirmed','possible','mapped','checked','none'];
  const pstat=p=>{const rs=I.rows.filter(r=>procOf(r).includes(p.id));const has=k=>rs.some(r=>r.label===k&&!(k==='confirmed'&&r.accepted));
    return has('confirmed')?['conf','Changes confirmed',rs.length]:has('mapped')?['map','To check',rs.length]:rs.length?['ok','Ready',rs.length]:['none','Not touched',0]};
  const run=I.n('mapped');
  return `<section class="panel d5verdict d5v-${v[0]}"><div class="d5vicon">${ico(v[0]==='go'?'check':v[0]==='nogo'?'alert':'clock',26)}</div><div class="grow"><span class="d5eyebrow">Next update · ${esc(I.upd.name)}</span><h2>${esc(v[1])}</h2><p>${esc(v[0]==='go'?'Every change that touches your processes has been tested and accepted.':v[0]==='nogo'?'Some changes affect high-risk steps in your processes. Review and accept them before the update reaches production.':`${run?`${run} change${run===1?'':'s'} to check by running your tests`:''}${run&&I.n('possible')?' and ':''}${I.n('possible')?`${I.n('possible')} to review`:''}.`)}</p></div>
    ${run?`<button class="btn pri" data-act="${I.upd.live?'d5l-imprun':'d5-imp-run'}" ${D5S().ui.lrun?'disabled':''}>${ico('target',15)} Check on the updated sandbox</button>`:''}</section>
   <section class="panel"><div class="between"><h2>Your business processes</h2><span class="faint xs">${I.rows.filter(r=>r.label!=='none').length} of ${I.rows.length} changes in this update matter to you</span></div>
    <div class="d5pgrid">${procs.map(p=>{const [k,l,n]=pstat(p);return `<div class="d5ipc d5ip-${k}"><span class="d5ipdot"></span><b>${esc(p.name)}</b><span class="d5ipl">${l}</span><small>${n?`${n} change${n===1?'':'s'} in this update`:'Nothing in this update'}</small></div>`}).join('')}</div></section>
   <section class="panel"><div class="between"><h2>What changes in this update</h2><label class="d5tech"><input type="checkbox" data-d5="itech" ${tech?'checked':''}> Show technical details</label></div>
    ${I.rows.slice().sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label)).map(r=>{const L=D5_PLAIN[r.label];const pn=procOf(r).map(id=>d5Proc(id).name);
     const what=r.label==='confirmed'?r.reason:r.label==='checked'?'Your tests passed on the updated sandbox, so nothing changes for your users.':r.label==='mapped'?`Touches ${pn.join(', ')}. Run your tests on the updated sandbox to see whether anything changes.`:r.label==='possible'?(/feature/i.test(r.reason)?'Depends on a feature we can’t see yet. Run the Fit Check discovery, or confirm it doesn’t apply.':'Could touch your processes; no reviewed mapping yet. Confirm whether it applies.'):r.reason;
     return `<div class="d5ich ${r.label==='none'?'d5dim':''}"><span class="d5ilab ${r.label==='confirmed'&&r.accepted?'d5i-ok':L[1]}">${r.label==='confirmed'&&r.accepted?'Accepted':L[0]}</span><div class="grow"><b>${esc(r.it.title)}</b><p>${esc(what)}</p>
      ${pn.length?`<div class="d5pchips">${pn.map(n=>`<span>${esc(n)}</span>`).join('')}</div>`:''}
      ${tech?`<div class="d5meta"><span>${esc(r.it.type)} · ${esc(D5.modules.find(m=>m.id===r.it.module).mono)}</span><span>${esc(r.reason)}</span></div>${r.tests.length?`<div class="d5tests">${r.tests.map(t=>`<span class="d5t">${esc(t.id)} · ${esc(t.name)}</span>`).join('')}</div>`:''}`:''}</div>
      ${r.label==='confirmed'?(r.accepted?`<span class="d5ok">${ico('check',13)} Tests updated</span>`:`<button class="btn sm pri" data-act="d5-imp-accept" data-v="${r.it.id}">Accept and update tests</button>`):r.label==='possible'?`<button class="btn sm" data-act="d5-imp-review" data-v="${r.it.id}">Doesn’t apply to us</button>`:''}</div>`}).join('')}</section>
   <details class="panel d5how"><summary><b>About this analysis</b><span class="faint xs">Profile: ${esc(I.profile.name)} · fingerprint <code>${esc(I.fp)}</code></span></summary>
    <p class="faint sm">${esc(I.upd.note)}</p>${!d5Profile()?`<p class="sm">No system profile yet, so feature-based changes can’t be ruled out. <button class="d5link" data-act="d5-goto" data-v="fit">Run the Fit Check discovery</button></p>`:''}
    <div class="d5rules">${order.map(k=>`<div><b>${D5_PLAIN[k][0]}</b> ${esc(D5_PLAIN[k][2])}.</div>`).join('')}</div></details>`}
const D5_FEEDIC={Rules:'shield','Fit Check':'target',Discovery:'search','Customer layer':'layers',Author:'import','Release impact':'zap',Scope:'settings'};
function d5FeedView(){const s=D5S();const all=s.ui.feedAll;const raw=s.feed.filter(x=>all||x.kind!=='Scope');
  const items=[];raw.forEach(x=>{const key=x.kind+'|'+x.text.replace(/\(fingerprint [0-9a-f]+\)|fingerprint [0-9a-f]+/g,'').replace(/\d+ of \d+/,'#');const last=items[items.length-1];if(!all&&last&&last.key===key){last.n++;return}items.push({...x,key,n:1})});
  const day=d=>{const t=new Date(d);const today=new Date();const y=new Date(Date.now()-864e5);return t.toDateString()===today.toDateString()?'Today':t.toDateString()===y.toDateString()?'Yesterday':t.toLocaleDateString(undefined,{day:'numeric',month:'long'})};
  let cur='';const rows=items.slice(0,all?300:40).map(x=>{const d=day(x.at);const hd=d!==cur?`<div class="d5fday">${d}</div>`:'';cur=d;return hd+`<div class="d5feed"><span class="d5fic">${ico(D5_FEEDIC[x.kind]||'clock',14)}</span><div class="grow">${esc(all?x.text:x.text.replace(/\s*\(fingerprint [0-9a-f]+\)|;?\s*fingerprint [0-9a-f]+/g,''))}${x.n>1?` <span class="faint xs">· ${x.n} times</span>`:''}<div class="faint xs">${esc(new Date(x.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))}${x.by?` · ${esc(x.by)}`:''}</div></div></div>`}).join('');
  return `<section class="panel"><div class="between"><h2>Change feed</h2><label class="d5tech"><input type="checkbox" data-d5="feedall" ${all?'checked':''}> Show all activity</label></div>
   <p class="faint xs">Approvals, Fit Checks, imports and update checks. Repeats are grouped.</p>${items.length?rows:`<div class="d5empty">${ico('clock',26)}<p class="faint">Nothing yet. Approvals, Fit Checks and update checks appear here.</p></div>`}</section>`}

/* ---------- Migrate: D365 edition shows the D365 sources only ---------- */
function mgTool(){if(edAll())return mgToolBase23();const keep=MG_TOOLS.filter(t=>t.k==='rsat'||t.k==='manual');
  const tile=t=>`<button class="mgtool mgs-${t.st}" data-act="mg-tool" data-v="${t.k}">${mgMono(t)}<span class="mgtt"><b>${esc(t.name)}</b><small>${esc(t.by)}</small></span>${t.st==='ready'?'<span class="mgtag ok">Available</span>':'<span class="mgtag acc">Already in Avo</span>'}</button>`;
  return `<section class="panel"><h2>Where are your D365 tests today?</h2><p class="faint sm">Bring your RSAT suites from Azure DevOps or files, or manual test cases.</p><div class="mgtools">${keep.map(tile).join('')}</div>
   <p class="faint xs">Product and company names are used only to identify the tools; Avo Assure isn’t affiliated with their owners.</p></section>`}

/* ---------- events ---------- */
const D5_SAMPLE=`Purchase orders above 50,000 USD need approval by a finance manager before confirmation.
Sales orders must not be confirmed when the customer is on credit hold.
The sales channel is required on every sales order.
Purchase orders above 75,000 USD require approval by the CFO before confirmation.
Employees should use the travel portal for bookings.`;
function d5Run(){const s=D5S();const res=d5FitRun(s.profile,s.modules);s.ui.running={results:res.results,done:0,full:res};render();
  const tick=()=>{const r=s.ui.running;if(!r)return;r.done++;if(r.done>=r.results.length){s.fit=r.full;s.ui.running=null;s.ui.fitStep='report';d5Feed('Fit Check',`Fit Check on ${r.full.env}: ${r.full.counts.ok} of ${r.full.results.length} tests work as-is (fingerprint ${r.full.fp})`,r.full.env);save()}if(st.view==='hub'&&st.hubTab==='fit')render();if(s.ui.running)setTimeout(tick,st.d5fast?0:140)};setTimeout(tick,st.d5fast?0:200)}
document.addEventListener('click',e=>{const a=e.target.closest('[data-act^="d5-"]');if(!a||/^d5-build/.test(a.dataset.act))return;e.stopImmediatePropagation();e.preventDefault();const s=D5S();const act=a.dataset.act,v=a.dataset.v;
  switch(act){
   case 'd5-proc':s.ui.proc=v;break;
   case 'd5-goto':if(v==='rules'){st.hubTab='org';s.ui.orgSub='rules'}else st.hubTab=v;break;
   case 'd5-sub':s.ui[a.dataset.k]=v;break;
   case 'd5-rule-sample':s.ui.draft={text:D5_SAMPLE,src:'Sample policy (demo)'};break;
   case 'd5-rule-read':{const t=(document.getElementById('d5RuleText')||{}).value||'';const src=((document.getElementById('d5RuleSrc')||{}).value||'').trim()||'Pasted text';if(t.trim().length<12){toast('Paste at least one full sentence.');return}
     const r=d5AddRules(t,src);s.ui.skipped=r.skipped;s.ui.draft={};toast(r.added?`${r.added} rule${r.added>1?'s':''} proposed. Approve each one to make it active.`:'No new rules found in that text.');break}
   case 'd5-rule-approve':{const r=s.rules.find(x=>x.id===v);if(!r)return;if(!(r.owner||'').trim()){toast('Add the rule owner before approving.');return}const conf=d5Conflicts(r).filter(c=>c.status==='active');if(conf.length){toast(`Conflicts with active ${conf.map(c=>c.id).join(', ')}. Retire it or discard this draft first.`);return}
     r.status='active';r.approvedBy=(typeof who==='function'?who():'')||r.owner;r.approvedAt=new Date().toISOString();d5Feed('Rules',`${r.id} approved by ${r.approvedBy}: ${d5Statement(r)}`,r.source);break}
   case 'd5-rule-retire':{const r=s.rules.find(x=>x.id===v);if(r){r.status='retired';d5Feed('Rules',`${r.id} retired`,r.source)}break}
   case 'd5-rule-drop':{const r=s.rules.find(x=>x.id===v);s.rules=s.rules.filter(x=>x.id!==v);if(r)d5Feed('Rules',`${r.id} discarded (draft)`,r.source);break}
   case 'd5-fit-connect':{const c=s.ui.conn;if(c.type==='production'){s.ui.connErr='Production is refused: the Fit Check creates and posts documents. Use a sandbox or UAT system.';break}s.ui.connErr='';
     s.profile=JSON.parse(JSON.stringify(D5_DEMO));s.profile.name=c.name||D5_DEMO.name;s.profile.le=c.le;s.profile.at=new Date().toISOString();
     d5Inscope().forEach(p=>p.steps.forEach(x=>{if((s.know[x.id]||'documented')==='documented')s.know[x.id]='observed'}));s.ui.fitStep='discover';d5Feed('Discovery',`System profile read from ${s.profile.name}: ${s.profile.featuresOn.length} features on, ${s.profile.customisations.length} forms differ from standard`,s.profile.name);break}
   case 'd5-fit-back':s.ui.fitStep='connect';break;
   case 'd5-fit-run':s.ui.fitStep='run';save();d5Run();return;
   case 'd5-fit-again':s.ui.fitStep='discover';break;
   case 'd5-fit-accept':{const f=s.fit;if(!f)return;f.customisations.forEach(c=>{const key=d5Hash(c);if(!s.layer.diffs.some(d=>d.key===key))s.layer.diffs.push({...c,key,base:D5_VERSION,approvedBy:typeof who==='function'?who():'',at:new Date().toISOString()})});
     f.results.forEach(r=>{if(r.cause==='ok')s.know[r.step]=s.know[r.step]==='customised'?'customised':'verified';if(r.cause==='custom')s.know[r.step]='customised'});
     s.ui.accepted=f.fp;d5Feed('Customer layer',`${f.customisations.length} customisations recorded as differences from engine ${D5_VERSION}; ${f.results.filter(r=>r.cause==='ok').length} steps verified`,f.env);break}
   case 'd5-imp-run':{const I=d5Impact();const items={};I.rows.filter(r=>r.label==='mapped').forEach(r=>{items[r.it.id]={changed:!!r.it.change,tests:r.tests.map(t=>t.id)}});s.impact.run={upd:I.upd.id,items:Object.assign({},(s.impact.run&&s.impact.run.upd===I.upd.id?s.impact.run.items:{}),items),at:new Date().toISOString()};
     const ch=Object.values(items).filter(x=>x.changed).length;d5Feed('Release impact',`${Object.keys(items).length} mapped items run on the updated sandbox: ${ch} confirmed change${ch===1?'':'s'}`,I.upd.name);break}
   case 'd5-imp-accept':{const I=d5Impact();s.impact.accepted[I.upd.id+':'+v]=true;const it=I.upd.items.find(x=>x.id===v);d5Feed('Release impact',`Accepted “${it?it.title:v}”: affected tests updated in your layer`,I.upd.name);break}
   case 'd5-imp-review':{const I=d5Impact();const by=(typeof who==='function'?who():'')||'reviewer';s.impact.reviewed[I.upd.id+':'+v]=`not affected, confirmed by ${by}`;const it=I.upd.items.find(x=>x.id===v);d5Feed('Release impact',`Reviewed “${it?it.title:v}”: not affected`,I.upd.name);break}
   default:return}
  save();render()},true);
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.d5)return;const s=D5S();
  if(t.dataset.d5==='mod'){const set=new Set(s.modules);t.checked?set.add(t.value):set.delete(t.value);s.modules=D5.modules.map(m=>m.id).filter(m=>set.has(m));d5Feed('Scope',`Modules in scope: ${s.modules.map(m=>D5.modules.find(x=>x.id===m).name).join(', ')||'none'}`);save();render();return}
  if(t.dataset.d5==='tech'){s.ui.tech=t.checked;save();render();return}
  if(t.dataset.d5==='itech'){s.ui.itech=t.checked;save();render();return}
  if(t.dataset.d5==='feedall'){s.ui.feedAll=t.checked;save();render();return}
  if(t.dataset.d5==='conn'){s.ui.conn[t.dataset.v]=t.value;s.ui.connErr='';save();return}
  if(t.dataset.d5==='owner'){const r=s.rules.find(x=>x.id===t.dataset.v);if(r){r.owner=t.value.trim();save()}}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='d5RuleText'||t.id==='d5RuleSrc'){const s=D5S();s.ui.draft=s.ui.draft||{};s.ui.draft[t.id==='d5RuleText'?'text':'src']=t.value}
  if(t.dataset&&t.dataset.d5==='owner'){const r=D5S().rules.find(x=>x.id===t.dataset.v);if(r)r.owner=t.value.trim()}});

/* ---------- Fit Check → test cases in Author ----------
   Engine scripts + discovered data + accepted customisations + active business rules,
   built the same way every time. Only offered after the Fit Check result is accepted. */
const D5_ACT=/Post|Invoice|Confirm|Product receipt|Qualify|Resolve/;
function d5Val(field,P,ctx){const M=P.master||{};const v={'Customer account':M.customers&&M.customers[0],'Customer group':'10','Currency':'USD','Credit limit':'50000','Credit ceiling':'50000','Site':M.site||'1','Warehouse':ctx.warehouse||M.defaultWarehouse||'13','Item number':(M.items||[])[0]||'1000','Quantity':'5','Unit price':'120',
  'Vendor account':(M.vendors||[])[0],'Vendor group':'10','Name':'Avo test','Invoice number':`INV-${ctx.id}`,'Invoice date':'Today','Amount':'1000','Method of payment':'CHECK','Account type':'Ledger','Account':(M.accounts||[])[0],'Debit':'100','Credit':'','Offset account':(M.accounts||[])[1],
  'Financial dimensions':(M.dimensions||[])[0],'Topic':'Avo test','Company':'Avo test company','Estimated revenue':'25000','Close date':'End of month','Case title':'Avo test case','Customer':M.ceAccount||'Avo test account','Priority':'Normal','Resolution type':'Problem solved','Sales channel':(M.salesChannels||[])[0]||'Online'}[field];return v==null?'':String(v)}
function d5Case(t,P,fit,diffs,rules){const st=d5Step(t.step);const proc=d5Proc(t.proc);const res=fit.results.find(r=>r.id===t.id)||{cause:'ok',msg:''};const notes=[];const groups=[];const ctx={id:t.id};
  /* data adaptation from the Fit Check: use a warehouse with stock */
  if(res.cause==='data'&&/inventory/i.test(res.msg)){const st0=(P.master.stock||{})[(P.master.items||[])[0]]||{};const wh=Object.keys(st0).sort().find(k=>st0[k]>0);if(wh){ctx.warehouse=wh;notes.push(`Uses warehouse ${wh}: the Fit Check found no stock in warehouse 13`)}}
  const dForm=diffs.filter(d=>d.form===st.form);const ren=f=>{const d=dForm.find(x=>x.kind==='renamed'&&x.field===f);return d?d.now:f};
  const extra=dForm.filter(d=>d.kind==='required-field').map(d=>d.field);
  /* a step that acts on a record first creates it, using the earlier step on the same form */
  const prev=!st.fields.length?proc.steps.slice(0,proc.steps.indexOf(st)).reverse().find(x=>x.form===st.form&&x.fields.length):null;
  const gone=dForm.filter(d=>d.kind==='missing-control').map(d=>d.field);if(gone.length)notes.push(`Leaves out ${gone.join(', ')}: not on the form in your system`);
  const fieldsOf=s=>[...s.fields.filter(f=>!gone.includes(f)).map(ren),...(s===st||s===prev?extra:[])];
  const nav=s=>({a:'Navigate',val:s.mi?`${s.form} [mi=${s.mi}]`:s.form});
  const entry=s=>[{a:'Click',el:{screen:s.form,name:'New',type:'button'}},...fieldsOf(s).map(f=>({a:/account|group|currency|site|warehouse|item|method|type|channel|priority|customer$/i.test(f)?'Select':'Enter',el:{screen:s.form,name:f,type:/account|group|currency|site|warehouse|item|method|type|channel|priority|customer$/i.test(f)?'lookup':'textbox'},col:f})),{a:'Click',el:{screen:s.form,name:'Save',type:'button'}}];
  if(prev)groups.push({name:`Prepare: ${prev.n.toLowerCase()}`,desc:`Creates the record this test acts on.${extra.length?` Includes ${extra.join(', ')}, required in your system.`:''}`,steps:[nav(prev),...entry(prev)]});
  const main=[nav(st)];if(st.fields.length)main.push(...entry(st));
  if(st.action){st.action.split('›').map(x=>x.trim()).forEach(b=>main.push({a:'Click',el:{screen:st.form,name:b,type:'button'}}));if(D5_ACT.test(st.action))main.push({a:'Click',el:{screen:st.form,name:'OK',type:'button'}})}
  const MB={screen:st.form,name:'Message bar',type:'label',expr:'page.locator(".messageBar-message, [role=\\"alert\\"]").first()'};
  if(st.fields.length&&!st.action){const f0=fieldsOf(st)[0];main.push({a:'Verify',el:{screen:st.form,name:f0,type:'textbox'},col:f0})}
  main.push({a:'Verify',el:MB,col:'Expected result',opt:true});
  groups.push({name:st.n,desc:`${proc.name} · step ${proc.steps.indexOf(st)+1}${extra.length&&st.fields.length?`. Includes ${extra.join(', ')}, required in your system`:''}.`,steps:main});
  if(extra.length)notes.push(`Adds ${extra.join(', ')}: required in your system (Fit Check)`);
  dForm.filter(d=>d.kind==='renamed').forEach(d=>notes.push(`“${d.field}” is “${d.now}” in your system`));
  const wf=dForm.find(d=>d.kind==='workflow-step');if(wf&&/Confirm/.test(st.action||'')){const who2=(wf.detail.match(/by (.+)$/)||[])[1]||'the approver';groups.push({name:`Approval by ${who2}`,desc:`Your system has an extra approval step (Fit Check): ${wf.detail}.`,steps:[{a:'Click',el:{screen:st.form,name:'Workflow',type:'button'}},{a:'Click',el:{screen:st.form,name:'Approve',type:'button'}},{a:'Verify',el:{screen:st.form,name:'Approval status',type:'label'},val:'Approved',opt:true}]});notes.push(`Adds the approval by ${who2}`)}
  if(['config','blocked','avo'].includes(res.cause)){const fix=res.cause==='config'?`Set up before running: ${res.msg}`:res.cause==='blocked'?`Give the test user access before running: ${res.msg}`:`Avo is fixing this on its side: ${res.msg}`;groups.unshift({name:'Before you run',desc:'Found by the Fit Check.',steps:[{a:'Review',val:fix,mig:{level:'attention',why:fix}}]});notes.push(D5_CAUSE[res.cause][0])}
  /* data: the standard row, then one row per business-rule check */
  const cols=[...new Set([...(prev?fieldsOf(prev):[]),...fieldsOf(st)]),'Expected result'];const base=Object.fromEntries(cols.map(c=>[c,c==='Expected result'?'':d5Val(c,P,ctx)]));
  const rows=[{id:'std',kind:'positive',v:base}];const applied=[];
  rules.filter(r=>r.status==='active'&&r.step===t.step).forEach(r=>{applied.push(r.id);const ch=d5Checks(r);
    if(r.kind==='threshold'){if(!cols.includes('Unit price')){cols.splice(cols.length-1,0,'Unit price');rows.forEach(x=>x.v['Unit price']=d5Val('Unit price',P,ctx));const g=groups.find(g=>g.steps.some(s=>s.el&&s.el.name==='Save'));if(g){const i=g.steps.findIndex(s=>s.el&&s.el.name==='Save');g.steps.splice(i,0,{a:'Enter',el:{screen:st.form,name:'Unit price',type:'textbox'},col:'Unit price'})}}
      [r.value,Math.round((r.value+0.01)*100)/100].forEach((tot,i)=>rows.push({id:`${r.id}-${i+1}`,kind:`${r.id} · ${i?'just above':'at'} the limit`,v:{...base,'Quantity':'1','Unit price':String(tot),'Expected result':ch[i].expect}}))}
    else if(r.kind==='block'){rows.push({id:`${r.id}-1`,kind:`${r.id} · ${r.condition}`,v:{...base,'Customer account':P.master.creditHold||base['Customer account'],'Expected result':ch[0].expect}})}
    else{rows.push({id:`${r.id}-1`,kind:`${r.id} · ${r.field} empty`,v:{...base,[r.field]:'','Expected result':ch[0].expect}})}});
  if(applied.length)notes.push(`Business rule${applied.length>1?'s':''} ${applied.join(', ')}: ${rows.length-1} check${rows.length===2?'':'s'}`);
  return {key:t.id,name:`D365 ${t.id} · ${t.name}`,proc:t.proc,groups,cols,rows,notes,cause:res.cause,rules:applied}}
function d5Plan(){const s=D5S();const f=s.fit;if(!f||!s.profile)return null;const sel=s.ui.bprocs||[...new Set(f.results.map(r=>r.proc))];
  const tests=d5Tests().filter(t=>f.results.some(r=>r.id===t.id)&&sel.includes(t.proc));const rules=s.rules;const cases=tests.map(t=>d5Case(t,s.profile,f,s.layer.diffs,rules));
  return {sel,cases,fp:d5Hash({fit:f.fp,diffs:s.layer.diffs.map(d=>d.key).sort(),rules:rules.filter(r=>r.status==='active').map(r=>r.key+':'+r.version).sort(),sel:[...sel].sort()})}}
function d5BuildPanel(){const s=D5S();const f=s.fit;if(!f)return '';
  if(s.ui.accepted!==f.fp)return `<section class="panel d5build d5locked">${ico('lock',18)}<div><h2>Build your test cases</h2><p class="faint sm">Accept the Fit Check into your layer first. Your test cases are built from this result, your customisations and your business rules.</p></div></section>`;
  const P=d5Plan();const procs=[...new Set(f.results.map(r=>r.proc))];const ws=Object.values(st.workspaces||{});const tgt=s.ui.bws||(st.ws&&st.workspaces[st.ws]?st.ws:'new');
  const n=P.cases.length,rows=P.cases.reduce((a,c)=>a+c.rows.length-1,0),adapt=P.cases.filter(c=>c.notes.length).length,todo=P.cases.filter(c=>['config','blocked','avo'].includes(c.cause)).length;
  const done=s.imported&&s.imported.fp===P.fp;
  return `<section class="panel d5build"><div class="between"><div><h2>Build your test cases</h2><p class="faint sm">Standard tests from the D365 engine, adapted to what the Fit Check found and to your active business rules. Imported into Author, ready to run.</p></div></div>
   <div class="d5bgrid"><div><div class="sidelabel">Processes</div>${procs.map(id=>`<label class="d5bp"><input type="checkbox" data-d5="bproc" value="${id}" ${P.sel.includes(id)?'checked':''}> ${esc(d5Proc(id).name)} <span class="faint xs">${f.results.filter(r=>r.proc===id).length} tests</span></label>`).join('')}</div>
    <div><div class="sidelabel">Import into</div><select class="field" data-d5="bws">${ws.map(w=>`<option value="${w.id}" ${tgt===w.id?'selected':''}>${esc(w.name)}</option>`).join('')}<option value="new" ${tgt==='new'?'selected':''}>New project: D365 regression</option></select>
     <label class="d5bp"><input type="checkbox" id="d5bLists" ${s.ui.blists===false?'':'checked'}> Create an execution list per process in Execute</label></div>
    <div class="d5bsum"><div><b>${n}</b><span>test cases</span></div><div><b>${adapt}</b><span>adapted to your system</span></div><div><b>${rows}</b><span>business-rule checks</span></div><div><b>${todo}</b><span>need a fix before running</span></div></div></div>
   <details class="d5det2"><summary><b>Preview the test cases</b><span class="faint xs">fingerprint <code>${esc(P.fp)}</code></span></summary>${P.cases.map(c=>`<div class="d5bc"><b>${esc(c.name)}</b><span class="faint xs">${c.groups.reduce((a,g)=>a+g.steps.length,0)} steps · ${c.rows.length} data row${c.rows.length>1?'s':''}</span>${c.notes.length?`<div class="d5pchips">${c.notes.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:''}</div>`).join('')}</details>
   <div class="row end">${done?`<span class="d5ok">${ico('check',14)} ${s.imported.cases} test cases in “${esc(s.imported.wsName)}”</span><button class="btn" data-act="d5-build-open">Open in Author</button>`:''}<button class="btn pri" data-act="d5-build-go" ${n?'':'disabled'}>${ico('import',15)} ${done?'Import again':`Import ${n} test case${n===1?'':'s'} into Author`}</button></div></section>`}
function d5FitReport(){const s=D5S();if(!s.fit)return d5FitConnect();return d5FitReportBase()+d5BuildPanel()}
function d5WriteCases(w,cases,stamp){
  const A=initAuthor(w);let root=A.folders.find(f=>f.d5root);if(!root){root={id:'F'+uid(),name:'D365 engine',open:true,parent:null,d5root:true};A.folders.push(root)}
  const sl=stdSignInLib(w);let created=0,updated=0;const byProc={};
  for(const c of cases){const proc=d5Proc(c.proc);let F=A.folders.find(f=>f.d5proc===c.proc);if(!F){F={id:'F'+uid(),name:proc.name,open:true,parent:root.id,d5proc:c.proc};A.folders.push(F)}
    const groups=[];if(sl)groups.push({id:'g'+uid(),name:'Sign in',desc:'Reusable sign-in',steps:[{id:uid(),a:'Library',lib:sl.id}]});
    c.groups.forEach(g=>groups.push({id:'g'+uid(),name:g.name,desc:g.desc,steps:g.steps.map(x=>{const o={id:uid(),a:x.a,val:x.val||'',col:x.col||null};if(x.el)o.el=rmEl(w,x.el).id;if(x.mig)o.mig=x.mig;if(x.opt)o.optional=true;return o})}));
    let ex=A.cases.find(x=>x.d5Key===c.key);let t=ex&&ex.table&&tbl(w,ex.table);if(!t){t={id:'T'+uid(),name:`${c.name} data`,cols:[],rows:[],src:'D365 engine',updated:now()};A.tables.push(t)}
    t.cols=c.cols.map(n=>({name:n,type:/quantity|amount|price|debit|credit$|revenue|limit|ceiling/i.test(n)?'number':/date/i.test(n)?'date':'text'}));t.rows=c.rows.map(r=>({id:r.id,kind:r.kind,v:r.v}));t.updated=now();
    const objective=`Built by the Dynamics 365 engine ${D5_VERSION} from Fit Check ${stamp.fit} on ${stamp.env}. ${c.notes.length?'Adapted: '+c.notes.join('; ')+'.':'Standard test, works as-is in your system.'}`;
    const meta={name:c.name,groups,table:t.id,updated:now(),by:who(),objective,d5:{fit:stamp.fit,plan:stamp.plan,engine:D5_VERSION,rules:c.rules,cause:c.cause}};
    if(ex){Object.assign(ex,meta);updated++}else{ex={id:'C'+uid(),folder:F.id,src:'d365-engine',assignee:me()&&me().id,d5Key:c.key,...meta};A.cases.push(ex);created++}
    (byProc[c.proc]=byProc[c.proc]||[]).push(ex)}
  return {created,updated,byProc}}
function d5Import(){const s=D5S();const P=d5Plan();if(!P||!P.cases.length)return;let w=s.ui.bws&&st.workspaces[s.ui.bws];if(!w&&s.ui.bws!=='new'&&st.ws)w=st.workspaces[st.ws];
  if(!w){let name='D365 regression',i=2;while(Object.values(st.workspaces).some(x=>x.name.toLowerCase()===name.toLowerCase()))name=`D365 regression ${i++}`;
    w=newWorkspace(name,s.modules.map(m=>D5.modules.find(x=>x.id===m).app),'Order to cash','',(typeof who==='function'?who():'')||'Me');st.workspaces[w.id]=w;st.ui[w.id]=ui0();log(w,'Workspace created from the D365 engine')}
  const {created,updated,byProc}=d5WriteCases(w,P.cases,{fit:s.fit.fp,env:s.fit.env,plan:P.fp});if(s.profile&&s.profile.live)d5EnsureEnv(w,s.ui.conn);
  let nl=0;const lists=!!(document.getElementById('d5bLists')||{checked:s.ui.blists!==false}).checked;
  if(lists){const X=initExec(w);let XF=X.folders.find(f=>f.d5);if(!XF){XF={id:'F'+xid(),name:'D365 engine',open:true,d5:true};X.folders.push(XF)}
    Object.entries(byProc).forEach(([pid,cs])=>{const items=cs.map(c=>({id:c.id,input:'default',onFailure:'inherit'}));let L=X.lists.find(l=>l.d5proc===pid);
      if(L)L.cases=items;else{L={id:'X'+xid(),name:`D365 · ${d5Proc(pid).name}`,folder:XF.id,cases:items,profile:'Regression',onFailure:'continue',config:xDefaults(),schedule:{mode:'off',at:'09:00'},preflight:{heal:false,impact:true},d5proc:pid};X.lists.push(L)}nl++})}
  const A=w.author;A.selected=(Object.values(byProc)[0]||[])[0]?Object.values(byProc)[0][0].id:A.selected;log(w,`D365 engine: ${created} new, ${updated} updated test cases from Fit Check ${s.fit.fp}`);
  s.imported={fp:P.fp,ws:w.id,wsName:w.name,cases:P.cases.length,at:new Date().toISOString()};s.ui.bws=w.id;
  d5Feed('Author',`${created} test case${created===1?'':'s'} created${updated?`, ${updated} updated`:''} in “${w.name}” from Fit Check ${s.fit.fp}${nl?`; ${nl} execution list${nl===1?'':'s'}`:''}`,'Fit Check');
  save();render();toast(`${created+updated} D365 test case${created+updated===1?'':'s'} in “${w.name}”${nl?`, ${nl} execution list${nl===1?'':'s'} in Execute`:''}.`)}
document.addEventListener('click',e=>{const a=e.target.closest('[data-act="d5-build-go"],[data-act="d5-build-open"]');if(!a)return;e.stopImmediatePropagation();e.preventDefault();const s=D5S();
  if(a.dataset.act==='d5-build-go'){if(!s.fit||s.ui.accepted!==s.fit.fp){toast('Accept the Fit Check into your layer first.');return}d5Import();return}
  if(s.imported&&st.workspaces[s.imported.ws]){st.ws=s.imported.ws;st.view='author';save();render()}},true);
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset)return;const s=D5S();
  if(t.dataset.d5==='bproc'){const cur=new Set(d5Plan().sel);t.checked?cur.add(t.value):cur.delete(t.value);s.ui.bprocs=D5.processes.map(p=>p.id).filter(id=>cur.has(id));save();render()}
  else if(t.dataset.d5==='bws'){s.ui.bws=t.value;save()}
  else if(t.id==='d5bLists'){s.ui.blists=t.checked;save()}});

/* ---------- live: your own D365 sandbox, through the Avo bridge on your PC ----------
   Discovery reads OData with an Entra app registration; the run uses the test user in a real browser.
   The client secret and the test user's password are kept in memory only. */
let d5Secret='',d5Pw='',d5Poll=null;
function d5Updates(){const s=D5S();return [...D5_UPDATES,...(s.impact.sources||[])]}
function d5Bridge(){return typeof bridgeOK!=='undefined'&&bridgeOK}
function d5FitConnect(){const s=D5S();const c=s.ui.conn;const live=c.mode==='live';const err=s.ui.connErr;const procs=d5Inscope();const sel=s.ui.fprocs||procs.map(p=>p.id);
  if(bridgeOK===null&&typeof checkBridge==='function')checkBridge().then(()=>{if(st.hubTab==='fit')render()});
  const fld=(k,l,ph,type)=>`<label><span>${l}</span><input class="field" data-d5="conn" data-v="${k}" ${type?`type="${type}"`:''} placeholder="${esc(ph||'')}" value="${esc(c[k]||'')}"></label>`;
  return `<section class="panel"><h2>Connect a D365 environment</h2><p class="faint sm">The Fit Check reads your system, runs the standard library for the processes you pick and shows what works as-is and what differs. Sandbox or UAT only: tests create and post documents.</p>
   <div class="d5seg"><button class="${!live?'on':''}" data-act="d5l-mode" data-v="demo">Avo demo sandbox</button><button class="${live?'on':''}" data-act="d5l-mode" data-v="live">Your D365 sandbox</button></div>
   ${live?`<div class="d5form">${fld('name','Environment name','Contoso UAT')}${fld('url','Environment URL','https://yourorg-uat.sandbox.operations.dynamics.com')}
     <label><span>Environment type</span><select class="field" data-d5="conn" data-v="type">${[['sandbox','Sandbox'],['uat','UAT'],['production','Production']].map(([v,l])=>`<option value="${v}" ${c.type===v?'selected':''}>${l}</option>`).join('')}</select></label>${fld('le','Legal entity','USMF')}</div>
     <div class="sidelabel d5sub">Read your system (Microsoft Entra app registration)</div>
     <div class="d5form">${fld('tenant','Tenant ID','00000000-0000-0000-0000-000000000000')}${fld('clientId','Client ID','Application (client) ID')}<label><span>Client secret</span><input class="field" id="d5Secret" type="password" placeholder="${d5Secret?'Entered · kept in memory only':'Kept in memory only, never saved'}"></label></div>
     <div class="sidelabel d5sub">Run tests (test user)</div>
     <div class="d5form">${fld('user','Test user','avo.test@yourorg.com')}<label><span>Password (optional)</span><input class="field" id="d5Pw" type="password" placeholder="${d5Pw?'Entered · kept in memory only':'Leave empty if you sign in below'}"></label></div>
     <div class="d5signin"><div class="grow"><b>Sign in once in the browser</b><p class="faint sm">Opens the sandbox in a browser on this PC. Sign in as the test user, including any multi-factor prompt, then press Done. Test runs reuse that sign-in.</p></div>
      ${s.ui.signing?`<button class="btn pri" data-act="d5l-signed">${ico('check',15)} Done, I’m signed in</button>`:`<button class="btn" data-act="d5l-signin">${ico('lock',15)} ${c.signedIn?'Sign in again':'Open the sign-in'}</button>`}${c.signedIn?`<span class="d5ok">${ico('check',13)} Signed in</span>`:''}</div>
     <div class="d5bridge ${d5Bridge()?'ok':''}">${ico(d5Bridge()?'check':'alert',14)} ${d5Bridge()?'The Avo live recorder is running on this PC.':'Start the Avo live recorder on this PC (Start Live Recorder.bat). It reaches your sandbox from inside your network.'}</div>
     <details class="d5det2 d5setup"><summary><b>First time: set up the app registration</b><span class="faint xs">about 10 minutes, once</span></summary><ol class="sm">
      <li>In the Azure portal, open <b>Microsoft Entra ID › App registrations › New registration</b>. Name it “Avo Assure Fit Check”. Copy the <b>Application (client) ID</b> and <b>Directory (tenant) ID</b>.</li>
      <li>Under <b>Certificates & secrets</b>, create a client secret and copy its <b>value</b>.</li>
      <li>In Dynamics 365, open <b>System administration › Setup › Microsoft Entra ID applications</b>, add the client ID and map it to a user with read access to customers, vendors, products and warehouses.</li>
      <li>Create a dedicated test user with the roles your processes need, in the legal entity you test.</li></ol></details>`
    :`<div class="d5form">${fld('name','Environment name')}${fld('url','URL')}<label><span>Environment type</span><select class="field" data-d5="conn" data-v="type">${[['sandbox','Sandbox'],['uat','UAT'],['production','Production']].map(([v,l])=>`<option value="${v}" ${c.type===v?'selected':''}>${l}</option>`).join('')}</select></label>${fld('le','Legal entity')}</div>
     <div class="d5note">${ico('shield',14)} <span>The Avo demo sandbox is a simulated D365 system with known customisations, for trying the Fit Check without a sandbox.</span></div>`}
   <div class="sidelabel d5sub">Processes to check</div><div class="d5pchk">${procs.map(p=>`<label class="d5bp"><input type="checkbox" data-d5="fproc" value="${p.id}" ${sel.includes(p.id)?'checked':''}> ${esc(p.name)} <span class="faint xs">${p.steps.reduce((a,x)=>a+x.tests.length,0)} tests</span></label>`).join('')}</div>
   ${err?`<div class="d5warn">${ico('alert',14)} ${esc(err)}</div>`:''}
   <div class="row end"><button class="btn pri" data-act="${live?'d5l-discover':'d5-fit-connect'}" ${s.ui.busy?'disabled':''}>${ico('arrow',15)} ${s.ui.busy?'Reading your system…':'Discover the system'}</button></div></section>`}
function d5FitDiscover(){const p=D5S().profile;if(!p)return d5FitConnect();if(!p.live)return d5FitDiscoverDemo();const s=D5S();const sel=s.ui.fprocs||d5Inscope().map(x=>x.id);const n=d5Tests().filter(t=>s.modules.includes(d5Proc(t.proc).module)&&sel.includes(t.proc)).length;
  const M=p.master;return `<section class="panel"><div class="between"><h2>${esc(p.name)}</h2>${d5Pill('observed','Read from your system')}</div><p class="faint xs">${esc(p.url)} · legal entity ${esc(p.le||'all')} · read ${esc(new Date(p.at).toLocaleString())}</p>
   <div class="d5kpis">${d5Kpi(p.legalEntities.length,'Legal entities',p.legalEntities.slice(0,4).join(', '))}${d5Kpi(M.customers.length,'Customers found',M.customers[0]?`tests use ${M.customers[0]}`:'none')}${d5Kpi(M.vendors.length,'Vendors found',M.vendors[0]?`tests use ${M.vendors[0]}`:'none')}${d5Kpi(M.items.length,'Products found',M.items[0]?`tests use ${M.items[0]}`:'none')}${d5Kpi((M.warehouses||[]).length,'Warehouses',M.defaultWarehouse?`tests use ${M.defaultWarehouse}`:'')}</div>
   <table class="d5tbl"><thead><tr><th>What Avo read</th><th>Data entity</th><th>Result</th></tr></thead><tbody>${p.read.map(r=>`<tr><td>${esc({legalEntities:'Legal entities',customers:'Customers',vendors:'Vendors',items:'Released products',warehouses:'Warehouses',onhand:'Stock on hand'}[r.key]||r.key)}</td><td><code>${esc(r.entity)}</code></td><td>${r.status==='read'?`${r.count} record${r.count===1?'':'s'}`:esc(r.status)}</td></tr>`).join('')}</tbody></table>
   <div class="d5note">${ico('alert',14)} <span>Features, number sequences and workflows aren’t readable this way. The run finds setup gaps, and release impact asks you to confirm feature-based changes.</span></div>
   <div class="row end"><button class="btn" data-act="d5-fit-back">Back</button><button class="btn pri" data-act="d5l-run" ${n?'':'disabled'}>${ico('target',15)} Run ${n} test${n===1?'':'s'} on your sandbox</button></div></section>`}
function d5FitRunView(){const s=D5S();const L=s.ui.lrun;if(!L)return d5FitRunViewDemo();const w=st.workspaces[L.ws];const run=w&&(w.runs||[]).find(r=>r.id===L.run);const jobs=run?run.jobs:[];const fin=jobs.filter(j=>/passed|failed|skipped|error/.test(j.state)).length;
  return `<section class="panel"><div class="between"><h2>Running on ${esc(s.profile.name)}</h2><span class="faint sm">${fin} of ${jobs.length||L.total}</span></div><div class="d5bar"><i style="width:${jobs.length?Math.round(fin/jobs.length*100):0}%"></i></div>
   <p class="faint xs">Tests run in a browser on this PC through the Avo live recorder${run&&run.error?'':' · you can keep working; results appear here'}.</p>${run&&run.error?`<div class="d5warn">${ico('alert',14)} ${esc(run.error)}</div><div class="row end"><button class="btn" data-act="d5-fit-again">Back</button></div>`:''}
   <div class="d5live">${jobs.map(j=>`<div class="d5lr"><span class="d5cause ${j.state==='passed'?'d5c-ok':j.state==='failed'?'d5c-custom':'d5c-data'}">${esc(j.state==='passed'?'Passed':j.state==='failed'?'Failed':j.state==='running'?'Running':'Queued')}</span><span class="grow">${esc(j.name)}</span></div>`).join('')}</div></section>`}
function d5FitWorkspace(c){const s=D5S();let w=Object.values(st.workspaces).find(x=>x.d5fit);
  if(!w){w=newWorkspace('D365 Fit Check',s.modules.map(m=>D5.modules.find(x=>x.id===m).app),'Fit Check','',(typeof who==='function'?who():'')||'Me');w.d5fit=true;st.workspaces[w.id]=w;st.ui[w.id]=ui0();log(w,'Workspace created for the D365 Fit Check')}
  return {w,env:d5EnsureEnv(w,c)}}
function d5EnsureEnv(w,c){const E=envList(w);let e=E.find(x=>x.d5);const rec={id:e?e.id:'ENV'+uid(),name:c.name||'D365 sandbox',url:c.url,company:c.le,user:c.user||'',vars:[{k:'COMPANY',v:c.le||'',secret:false}],d5:true};if(e)Object.assign(e,rec);else E.push(rec);w.envSel=rec.id;if(d5Pw)envSecrets[rec.id+':pw']=d5Pw;return rec}
async function d5RunList(w,env,cases,name,flag){const X=initExec(w);let XF=X.folders.find(f=>f.d5);if(!XF){XF={id:'F'+xid(),name:'D365 engine',open:true,d5:true};X.folders.push(XF)}
  let L=X.lists.find(l=>l[flag]);const items=cases.map(c=>({id:c.id,input:'default',onFailure:'inherit'}));
  if(!L){L={id:'X'+xid(),name,folder:XF.id,cases:items,profile:'Regression',onFailure:'continue',config:xDefaults(),schedule:{mode:'off',at:'09:00'},preflight:{heal:false,impact:false}};L[flag]=true;X.lists.push(L)}else L.cases=items;
  Object.assign(L.config,{env:env.id,reuseSignIn:true,retries:0,browsers:['chromium']});await xExecute(w,L);return w.runs.find(r=>r.list===L.id)}
function d5MsgOf(job){const st0=((job.result||{}).steps||[]).find(x=>!x.ok&&!x.skipped);if(!st0)return '';const msgs=((st0.actual||{}).messages)||[];
  const hit=msgs.find(m=>D5_RULES.some(r=>r.re.test(m)));if(hit)return hit;const f=(st0.reason||'').match(/found “(.+)”/);if(f&&D5_RULES.some(r=>r.re.test(f[1])))return f[1];return (st0.reason||'Step failed')+(msgs[0]?` · page said: ${msgs[0]}`:'')}
async function d5LiveRun(){const s=D5S();const p=s.profile;const c=s.ui.conn;if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge()){s.ui.connErr='Start the Avo live recorder on this PC first (Start Live Recorder.bat).';s.ui.fitStep='connect';save();render();return}
  const sel=s.ui.fprocs||d5Inscope().map(x=>x.id);const tests=d5Tests().filter(t=>s.modules.includes(d5Proc(t.proc).module)&&sel.includes(t.proc));
  const {w,env}=d5FitWorkspace(c);const cases=tests.map(t=>d5Case(t,p,{results:[]},[],s.rules));const {byProc}=d5WriteCases(w,cases,{fit:'live run',env:p.name,plan:d5Hash(cases.map(x=>x.key))});
  s.ui.fitStep='run';s.ui.lrun={ws:w.id,run:null,total:tests.length};save();render();
  const run=await d5RunList(w,env,Object.values(byProc).flat(),'D365 Fit Check','d5fit');if(!run){s.ui.lrun=null;s.ui.fitStep='discover';save();render();return}
  s.ui.lrun.run=run.id;save();clearInterval(d5Poll);d5Poll=setInterval(()=>{const r=w.runs.find(x=>x.id===run.id);if(!r)return;if(r.state==='done'){clearInterval(d5Poll);d5LiveFinish(w,r)}else if(st.view==='hub'&&st.hubTab==='fit')render()},1500)}
function d5LiveFinish(w,run){const s=D5S();const p=s.profile;if(run.error){s.ui.lrun=null;s.ui.fitStep='discover';s.ui.connErr=run.error;save();render();return}
  const byCase=new Map();run.jobs.forEach(j=>{if(!byCase.has(j.caseId))byCase.set(j.caseId,j)});const results=[];
  for(const [cid,j] of byCase){const cs=w.author.cases.find(x=>x.id===cid);const t=cs&&d5TestById(cs.d5Key);if(!t)continue;const msg=j.state==='passed'?'':d5MsgOf(j);const c=d5Classify(t,msg);results.push({id:t.id,name:t.name,proc:t.proc,step:t.step,form:t.form,msg,cause:c.cause,rule:c.rule})}
  results.sort((a,b)=>d5Tests().findIndex(t=>t.id===a.id)-d5Tests().findIndex(t=>t.id===b.id));
  const cust=[];results.filter(r=>r.cause==='custom').forEach(r=>{let m;const t=d5TestById(r.id);if((m=r.msg.match(D5_RULES[0].re)))cust.push({form:r.form,kind:'required-field',field:m[1]});else if((m=r.msg.match(D5_RULES[1].re)))cust.push({form:r.form,kind:'missing-control',field:m[1]});else if((m=r.msg.match(D5_RULES[2].re)))cust.push({form:r.form,kind:'workflow-step',detail:`Extra approval by ${m[1]}`})});
  const uniq=[...new Map(cust.map(c=>[d5Hash(c),c])).values()];const count=k=>results.filter(r=>r.cause===k).length;const {at,read,...stable}=p;
  s.fit={at:new Date().toISOString(),engine:D5_VERSION,env:p.name,modules:[...s.modules],results,counts:Object.fromEntries(Object.keys(D5_CAUSE).map(k=>[k,count(k)])),fp:d5Hash({engine:D5_VERSION,profile:stable,results:results.map(r=>[r.id,r.cause,r.msg])}),customisations:uniq,live:true,run:run.id,ws:w.id};
  p.customisations=uniq;s.ui.lrun=null;s.ui.fitStep='report';d5Feed('Fit Check',`Live Fit Check on ${p.name}: ${count('ok')} of ${results.length} tests work as-is (fingerprint ${s.fit.fp})`,p.name);save();render()}
/* release notes → an update the engine can map */
const D5_MAP=[[/sales orders?|sales order header|sales order lines?/i,['All sales orders']],[/packing slip/i,['All sales orders']],[/purchase orders?/i,['All purchase orders']],[/product receipt/i,['All purchase orders']],[/purchase requisition/i,['Purchase requisitions']],[/vendor invoice|invoice automation|pending vendor invoice/i,['Pending vendor invoices']],[/general journal|journal lines?|ledger journal/i,['General journals']],[/customer payment|payment journal/i,['Customer payments']],[/customer master|credit limit|credit management|customer record/i,['All customers']],[/vendor master|vendor record/i,['All vendors']],[/\bleads?\b/i,['Leads']],[/opportunit/i,['Opportunities']],[/\bcases?\b|case management/i,['Cases']]];
const D5_WEAK=['customer','vendor','invoice','inventory','warehouse','journal','ledger','financial dimension','approval','workflow','payment','purchase','sales'];
function d5NotesToUpdate(name,src,items){const its=items.map((x,i)=>{const text=`${x.module||''} ${x.title} ${x.detail||''}`;const forms=[...new Set(D5_MAP.filter(m=>m[0].test(text)).flatMap(m=>m[1]))];
    return {id:'N'+(i+1),module:/\b(lead|opportunit|case|customer service|sales hub|dataverse|customer engagement|field service)\b/i.test(text)?'ce':'fo',type:/deprecat|removed|no longer/i.test(text)?'Deprecated':/enabled by default|mandatory|on by default/i.test(text)?'Switched on by default':'Changed',title:x.title.slice(0,240),forms,keywords:forms.length?[]:D5_WEAK.filter(k=>text.toLowerCase().includes(k)),change:''}});
  return {id:'u'+d5Hash({name,src,t:its.map(x=>x.title)}),name,live:true,note:`From ${src}, loaded ${new Date().toLocaleDateString()}. Mapped to your processes by the engine’s reviewed phrase list (${D5_VERSION}).`,items:its}}
function d5PasteItems(text){return text.replace(/\r/g,'').split('\n').map(l=>l.trim()).filter(l=>l.length>5&&!/^(module|feature( name)?|name|area)\b/i.test(l)).map(l=>{const c=l.split('\t').map(x=>x.trim()).filter(Boolean);return c.length>1?{module:c[0],title:c[1],detail:c.slice(2).join(' ')}:{module:'',title:l,detail:''}})}
function d5AddUpdate(u){const s=D5S();s.impact.sources=(s.impact.sources||[]).filter(x=>x.id!==u.id);s.impact.sources.push(u);s.impact.upd=u.id;s.ui.notesOpen=false;d5Feed('Release impact',`Loaded “${u.name}”: ${u.items.length} items`,u.note)}
function d5ImpactView(){const s=D5S();const ups=d5Updates();const o=s.ui.notesOpen;const busy=s.ui.nbusy;
  return `<section class="panel d5srcbar"><div class="row"><span class="sidelabel">Update</span><select class="field" data-d5="upd">${ups.map(u=>`<option value="${u.id}" ${u.id===(s.impact.upd||'sample-a')?'selected':''}>${esc(u.name)}${u.live?'':' (sample)'}</option>`).join('')}</select></div><button class="btn sm" data-act="d5l-notes-open">${ico('import',14)} Load release notes</button></section>
   ${o?`<section class="panel"><h2>Load release notes</h2><div class="d5two"><div><div class="sidelabel">From Microsoft Learn</div><p class="faint xs">Paste the address of the “What’s new or changed” page for the version. The live recorder on this PC downloads it.</p><input class="field" id="d5NotesUrl" placeholder="https://learn.microsoft.com/…" value="${esc(s.ui.notesUrl||'')}"><div class="row end"><button class="btn pri" data-act="d5l-notes-fetch" ${busy?'disabled':''}>${busy?'Fetching…':'Fetch'}</button></div></div>
     <div><div class="sidelabel">Paste</div><p class="faint xs">One change per line, or rows copied from a table (module, feature, description).</p><input class="field" id="d5NotesName" placeholder="Name, e.g. Service update 10.0.x" value="${esc(s.ui.notesName||'')}"><textarea class="field d5ta" id="d5NotesText" placeholder="Sales order header: …"></textarea><div class="row end"><button class="btn pri" data-act="d5l-notes-paste">Read pasted notes</button></div></div></div>
     ${s.ui.notesErr?`<div class="d5warn">${ico('alert',14)} ${esc(s.ui.notesErr)}</div>`:''}</section>`:''}`+d5ImpactViewBase()}
async function d5LiveImpactRun(){const s=D5S();const I=d5Impact();const mapped=I.rows.filter(r=>r.label==='mapped');if(!mapped.length)return;if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge()){toast('Start the Avo live recorder on this PC first.');return}
  const ids=[...new Set(mapped.flatMap(r=>r.tests.map(t=>t.id)))];let w=s.imported&&st.workspaces[s.imported.ws];if(!w||!w.author||!w.author.cases.some(c=>c.d5Key))w=Object.values(st.workspaces).find(x=>x.d5fit);
  if(!w){toast('Run the Fit Check on your sandbox first, so Avo has your tests.');return}const env=envList(w).find(e=>e.d5)||(s.profile&&s.profile.live?d5EnsureEnv(w,s.ui.conn):curEnv(w));if(!env){toast('Set the sandbox environment in the Fit Check first.');return}
  const cases=w.author.cases.filter(c=>ids.includes(c.d5Key));if(!cases.length){toast('None of the affected tests are in your project yet. Build your test cases from the Fit Check first.');return}
  s.ui.lrun={ws:w.id,run:null,impact:true};save();render();const run=await d5RunList(w,env,cases,'D365 · update check','d5upd');if(!run){s.ui.lrun=null;save();render();return}s.ui.lrun.run=run.id;
  clearInterval(d5Poll);d5Poll=setInterval(()=>{const r=w.runs.find(x=>x.id===run.id);if(!r||r.state!=='done')return;clearInterval(d5Poll);const failed=new Set();r.jobs.forEach(j=>{const c=w.author.cases.find(x=>x.id===j.caseId);if(c&&j.state!=='passed')failed.add(c.d5Key)});
    const items={};mapped.forEach(m=>{const f=m.tests.filter(t=>failed.has(t.id));items[m.it.id]={changed:f.length>0,tests:m.tests.map(t=>t.id),why:f.length?`Failed on the updated sandbox: ${f.map(t=>t.id).join(', ')}`:''}});
    s.impact.run={upd:I.upd.id,items:Object.assign({},(s.impact.run&&s.impact.run.upd===I.upd.id?s.impact.run.items:{}),items),at:new Date().toISOString(),live:true};s.ui.lrun=null;
    d5Feed('Release impact',`${mapped.length} mapped changes checked on ${env.name}: ${Object.values(items).filter(x=>x.changed).length} confirmed`,I.upd.name);save();render()},1500)}
document.addEventListener('click',async e=>{const a=e.target.closest('[data-act^="d5l-"]');if(!a)return;e.stopImmediatePropagation();e.preventDefault();const s=D5S();const c=s.ui.conn;const v=a.dataset.v;
  switch(a.dataset.act){
   case 'd5l-mode':c.mode=v;if(v==='live'&&c.name===D5_DEMO.name){c.name='';c.url=''}if(v==='demo'){c.name=D5_DEMO.name;c.url='https://avo-demo-sandbox.simulated'}s.ui.connErr='';break;
   case 'd5l-signin':{if(!/^https?:\/\/.+/i.test(c.url||'')){s.ui.connErr='Enter the environment URL first.';break}if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge()){s.ui.connErr='Start the Avo live recorder on this PC first (Start Live Recorder.bat).';break}
     const r=await bridge('/start',{url:c.url,reuseSignIn:true},60000).catch(x=>({ok:false,reason:x.message}));if(!r||!r.ok){s.ui.connErr=(r&&r.reason)||'The live recorder didn’t answer.';break}s.ui.signing=true;s.ui.connErr='';break}
   case 'd5l-signed':{const r=await bridge('/stop',{saveSignIn:true},30000).catch(x=>({ok:false,reason:x.message}));s.ui.signing=false;if(r&&r.ok){c.signedIn=new Date().toISOString();toast('Sign-in saved on this PC for test runs.')}else s.ui.connErr=(r&&r.reason)||'Couldn’t save the sign-in.';break}
   case 'd5l-discover':{if(c.type==='production'){s.ui.connErr='Production is refused: the Fit Check creates and posts documents. Use a sandbox or UAT system.';break}
     if(!/^https?:\/\/.+/i.test(c.url||'')){s.ui.connErr='Enter the environment URL, starting with https://';break}if(!c.tenant||!c.clientId||!d5Secret){s.ui.connErr='Enter the tenant ID, client ID and client secret.';break}
     if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge()){s.ui.connErr='Start the Avo live recorder on this PC first (Start Live Recorder.bat).';break}
     s.ui.busy=true;s.ui.connErr='';render();const r=await bridge('/d365/discover',{url:c.url,le:c.le,tenant:c.tenant,clientId:c.clientId,secret:d5Secret},90000).catch(x=>({ok:false,reason:x.message}));s.ui.busy=false;
     if(!r||!r.ok){s.ui.connErr=(r&&r.reason)||'The live recorder didn’t answer.';break}const d=r.data;const st0=d.stock||{};const items=[...d.items].sort((x,y)=>(Object.values(st0[y]||{}).some(q=>q>0)?1:0)-(Object.values(st0[x]||{}).some(q=>q>0)?1:0));
     const it0=items[0];const whs=st0[it0]?Object.keys(st0[it0]).sort().filter(k=>st0[it0][k]>0):[];
     s.profile={id:'live',live:true,name:c.name||'Your D365 sandbox',url:c.url,le:c.le,version:'Not readable through OData',legalEntities:d.legalEntities,featuresOn:[],featuresKnown:false,featuresOff:[],numberSequences:null,customisations:[],workflows:null,read:r.read,at:r.at,answers:{},
       master:{customers:d.customers,items,vendors:d.vendors,warehouses:d.warehouses,defaultWarehouse:whs[0]||d.warehouses[0]||'',site:'',stock:st0,salesChannels:[],accounts:[],dimensions:[],ceAccount:''}};
     d5Inscope().forEach(p=>p.steps.forEach(x=>{if((s.know[x.id]||'documented')==='documented')s.know[x.id]='observed'}));s.ui.fitStep='discover';
     d5Feed('Discovery',`Read ${s.profile.name}: ${d.legalEntities.length} legal entities, ${d.customers.length} customers, ${d.items.length} products, ${d.vendors.length} vendors`,c.url);break}
   case 'd5l-run':save();await d5LiveRun();return;
   case 'd5l-notes-open':s.ui.notesOpen=!s.ui.notesOpen;s.ui.notesErr='';break;
   case 'd5l-notes-fetch':{const u=(document.getElementById('d5NotesUrl')||{}).value||'';s.ui.notesUrl=u.trim();if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge()){s.ui.notesErr='Start the Avo live recorder on this PC to fetch pages, or paste the notes.';break}
     s.ui.nbusy=true;render();const r=await bridge('/d365/notes',{url:s.ui.notesUrl},60000).catch(x=>({ok:false,reason:x.message}));s.ui.nbusy=false;if(!r||!r.ok){s.ui.notesErr=(r&&r.reason)||'The live recorder didn’t answer.';break}
     d5AddUpdate(d5NotesToUpdate(r.title||'Release notes',r.url,r.items));s.ui.notesErr='';toast(`${r.items.length} changes loaded from Microsoft Learn.`);break}
   case 'd5l-notes-paste':{const t=(document.getElementById('d5NotesText')||{}).value||'';const nm=((document.getElementById('d5NotesName')||{}).value||'').trim()||'Pasted release notes';const its=d5PasteItems(t);if(!its.length){s.ui.notesErr='Paste at least one change, one per line.';break}
     d5AddUpdate(d5NotesToUpdate(nm,'pasted notes',its));s.ui.notesErr='';toast(`${its.length} changes read.`);break}
   case 'd5l-imprun':await d5LiveImpactRun();return;
   default:return}
  save();render()},true);
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset)return;const s=D5S();
  if(t.dataset.d5==='fproc'){const cur=new Set(s.ui.fprocs||d5Inscope().map(x=>x.id));t.checked?cur.add(t.value):cur.delete(t.value);s.ui.fprocs=D5.processes.map(p=>p.id).filter(id=>cur.has(id));save();render()}
  else if(t.dataset.d5==='upd'){s.impact.upd=t.value;save();render()}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='d5Secret')d5Secret=t.value;else if(t.id==='d5Pw')d5Pw=t.value;else if(t.id==='d5NotesName')D5S().ui.notesName=t.value});
