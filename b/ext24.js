/* ===== ext24: Dynamics 365 engine (D365 edition) =====
   One deterministic engine inside the Knowledge Hub: standard knowledge, business rules,
   release impact and Fit Check. Same inputs always give the same results; every item
   carries its source and status; nothing proposed becomes active without approval. */
const D5_VERSION='2026.12.1';
const D5_EDITION_APPS=['d365fo','d365ce'];
function edAll(){return st.edition==='all'}
function avoEdition(e){st.edition=e==='all'?'all':'d365';save();render()}
function appsShown(){return edAll()?APPLIST:APPLIST.filter(a=>D5_EDITION_APPS.includes(a.id))}
function hubTabs24(t){if(edAll())return t;return [['engine','layers','D365 engine'],['rules','shield','Business rules'],['impact','zap','Release impact'],['fit','target','Fit Check'],['feed','clock','Change feed'],...t.filter(x=>x[0]!=='standard')]}
const D5_TABS=['engine','rules','impact','fit','feed'];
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
function d5Impact(){const s=D5S();const upd=D5_UPDATES.find(u=>u.id===s.impact.upd)||D5_UPDATES[0];const prof=d5Profile()||{featuresOn:[],name:'Standard profile (no discovery yet)'};const inScope=d5Inscope();const tests=inScope.flatMap(p=>p.steps.flatMap(st=>st.tests));
  const run=s.impact.run&&s.impact.run.upd===upd.id?s.impact.run:null;
  const rows=upd.items.map(it=>{let label,reason='',hit=[];
    if(!s.modules.includes(it.module)){label='none';reason='Module not in your scope'}
    else if(it.feature&&!prof.featuresOn.includes(it.feature)){label='none';reason=d5Profile()?`Feature “${it.feature}” is not switched on in your system`:`Feature “${it.feature}”: run discovery to know if you use it`;if(!d5Profile())label='possible'}
    else if(it.forms.length&&(hit=tests.filter(t=>it.forms.includes(t.form))).length){label='mapped';reason=`Touches ${it.forms.join(', ')}`}
    else if((it.keywords||[]).length){const steps=inScope.flatMap(p=>p.steps);const k=it.keywords.find(k=>steps.some(st=>(st.n+' '+st.fields.join(' ')).toLowerCase().includes(k)));if(k){label='possible';reason=`Keyword “${k}” matches your process steps; no reviewed mapping yet`}else{label='none';reason='Touches nothing in your scope'}}
    else{label='none';reason='Touches nothing in your scope'}
    if(label==='possible'&&s.impact.reviewed[upd.id+':'+it.id]){label='none';reason='Reviewed: '+s.impact.reviewed[upd.id+':'+it.id]}
    if(label==='mapped'&&run){const r=run.items[it.id];if(r){label=r.changed?'confirmed':'checked';reason=r.changed?it.change:'Affected tests passed on the updated sandbox'}}
    return {it,label,reason,tests:hit,accepted:!!s.impact.accepted[upd.id+':'+it.id]}});
  const n=k=>rows.filter(r=>r.label===k).length;const open=rows.filter(r=>r.label==='confirmed'&&!r.accepted);
  const verdict=open.some(r=>r.tests.some(t=>d5Step(t.step).risk==='high'))?['nogo','Not ready','Confirmed changes on high-risk steps are not resolved yet.']:(n('mapped')||n('possible')||open.length)?['review','Ready after review',`${n('mapped')} mapped item${n('mapped')===1?'':'s'} to run and ${n('possible')} to review.`]:['go','Ready','Every affected test was run on the updated sandbox and all changes are accepted.'];
  return {upd,rows,n,verdict,profile:prof,fp:d5Hash({engine:D5_VERSION,upd:upd.id,modules:[...s.modules].sort(),features:[...(prof.featuresOn||[])].sort(),run:run?run.items:null})}}

/* ---------- views ---------- */
function viewHub(){const s=D5S();if(edAll())return viewHubPacks24();if(!st.hubTab||st.hubTab==='standard')st.hubTab='engine';
  if(!D5_TABS.includes(st.hubTab))return viewHubPacks24().replace(/<span class="chip"><span class="pulse"><\/span> Learning continuously<\/span>|<span class="chip">\d+ standard packs?<\/span>/,d5Chip());
  const h=viewHubBase().replace(/<span class="chip"><span class="pulse"><\/span> Learning continuously<\/span>/,d5Chip());
  const body={engine:d5Engine,rules:d5RulesView,impact:d5ImpactView,fit:d5FitView,feed:d5FeedView}[st.hubTab]();return h+`<div class="d5wrap">${body}</div>`}
function d5Chip(){return `<span class="chip">${ico('layers',13)} Dynamics 365 engine ${D5_VERSION}</span><span class="chip">${ico('check',13)} Deterministic: same inputs, same results</span>`}
function d5Kpi(n,l,sub){return `<div class="d5kpi"><b>${n}</b><span>${esc(l)}</span>${sub?`<small>${esc(sub)}</small>`:''}</div>`}
function d5Engine(){const s=D5S();const procs=d5Inscope();const steps=procs.flatMap(p=>p.steps);const tests=steps.flatMap(x=>x.tests);
  const ver=steps.filter(x=>d5Status(x)==='verified').length;const cust=steps.filter(x=>d5Status(x)==='customised').length;const proven=ver+cust;const pct=steps.length?Math.round(proven/steps.length*100):0;
  const active=s.rules.filter(r=>r.status==='active').length;const drafts=s.rules.filter(r=>r.status==='draft').length;const I=d5Impact();const v=I.verdict;
  const sel=procs.find(p=>p.id===s.ui.proc)||procs[0];
  const tile=(tab,ic,n,l,sub,tone)=>`<button class="d5out ${tone||''}" data-act="d5-goto" data-v="${tab}"><span class="d5oic">${ico(ic,18)}</span><b>${n}</b><span class="d5ol">${esc(l)}</span><small>${esc(sub)}</small></button>`;
  const next=[];if(!s.profile)next.push(['fit','target','Check your system','See in about an hour what works as-is and what your customisations change.','Run a Fit Check']);
   if(!active)next.push(['rules','shield','Protect your policies','Turn approval limits and policies into checks that run in every test.','Add business rules']);
   if(v[0]!=='go')next.push(['impact','zap','Prepare for the next update','Know which processes the next Microsoft update touches before it reaches production.','Review release impact']);
   next.push(['migrate','arrow','Move off RSAT','Bring your RSAT suites from Azure DevOps before Microsoft ends support after 15 May 2027.','Migrate tests']);
  return `<section class="panel d5exec"><div class="grow"><span class="d5eyebrow">Dynamics 365 engine · ${D5_VERSION}</span><h2>Your Dynamics 365 testing at a glance</h2>
     <p class="faint">Ready-made processes and tests for Dynamics 365, checked against your own system and your own policies.</p>
     <div class="d5mods">${D5.modules.map(m=>`<label class="d5mod ${s.modules.includes(m.id)?'on':''}"><input type="checkbox" data-d5="mod" value="${m.id}" ${s.modules.includes(m.id)?'checked':''}><b>${esc(m.mono)}</b><span>${esc(m.name)}</span></label>`).join('')}</div></div>
    <div class="d5ringwrap"><div class="d5ring" style="--p:${pct}"><div><b>${pct}%</b><span>proven on<br>your system</span></div></div></div></section>
   <div class="d5outs">${tile('engine','layers',procs.length,'Business processes covered',`${steps.length} steps · ${tests.length} ready-made tests`)}${tile('fit','target',`${proven}<em>/${steps.length}</em>`,'Steps proven on your system',s.profile?`${ver} verified · ${cust} customised`:'Run a Fit Check to start',proven?'ok':'')}${tile('rules','shield',active,'Policies protected',drafts?`${drafts} waiting for approval`:active?'checked in every test':'None yet',active?'ok':'')}${tile('impact','zap',esc(v[1]),'Next update',I.upd.name,v[0]==='go'?'ok':v[0]==='nogo'?'bad':'warn')}</div>
   <section class="panel"><div class="between"><h2>What to do next</h2><span class="faint xs">Recommended from where you are today</span></div>
    <div class="d5next">${next.slice(0,4).map((n,i)=>`<div class="d5nc"><span class="d5nn">${i+1}</span><div class="grow"><b>${ico(n[1],15)} ${esc(n[2])}</b><p>${esc(n[3])}</p></div><button class="btn sm ${i===0?'pri':''}" data-act="${n[0]==='migrate'?'nav-migrate':'d5-goto'}" data-v="${n[0]}">${esc(n[4])}</button></div>`).join('')}</div></section>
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
function d5DiffText(c){return c.kind==='required-field'?`extra required field “${c.field}”`:c.kind==='renamed'?`“${c.field}” is now “${c.now}”`:c.kind==='workflow-step'?c.detail:c.detail||c.kind}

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

function d5FitView(){const s=D5S();const steps=[['connect','Connect'],['discover','Discover'],['run','Run'],['report','Report']];const cur=s.ui.fitStep;const idx=steps.findIndex(x=>x[0]===cur);
  const nav=`<nav class="d5steps">${steps.map(([k,l],i)=>`<span class="d5stp ${i===idx?'on':''} ${i<idx?'done':''}"><i>${i<idx?ico('check',12):i+1}</i>${l}</span>`).join('<b class="d5sep"></b>')}</nav>`;
  const body={connect:d5FitConnect,discover:d5FitDiscover,run:d5FitRunView,report:d5FitReport}[cur]();return nav+body}
function d5FitConnect(){const c=D5S().ui.conn;const err=D5S().ui.connErr;
  return `<section class="panel"><h2>Connect a D365 environment</h2><p class="faint sm">The Fit Check reads your system, runs the standard library for the modules in scope and shows what works as-is and what differs. It runs only on sandbox or UAT systems: tests create and post documents.</p>
   <div class="d5form"><label><span>Environment name</span><input class="field" data-d5="conn" data-v="name" value="${esc(c.name)}"></label><label><span>URL</span><input class="field" data-d5="conn" data-v="url" value="${esc(c.url)}"></label>
    <label><span>Environment type</span><select class="field" data-d5="conn" data-v="type">${[['sandbox','Sandbox'],['uat','UAT'],['production','Production']].map(([v,l])=>`<option value="${v}" ${c.type===v?'selected':''}>${l}</option>`).join('')}</select></label><label><span>Legal entity</span><input class="field" data-d5="conn" data-v="le" value="${esc(c.le)}"></label></div>
   ${err?`<div class="d5warn">${ico('alert',14)} ${esc(err)}</div>`:''}
   <div class="d5note">${ico('shield',14)} <span>This build runs the Fit Check on the Avo demo sandbox, a simulated D365 system with known customisations. Live discovery of your own sandbox uses the Avo agent inside your network; credentials stay in your vault.</span></div>
   <div class="row end"><button class="btn pri" data-act="d5-fit-connect">${ico('arrow',15)} Discover the system</button></div></section>`}
function d5FitDiscover(){const p=D5S().profile;if(!p)return d5FitConnect();
  return `<section class="panel"><div class="between"><h2>${esc(p.name)}</h2>${d5Pill('observed','Discovered')}</div>
   <div class="d5kpis">${d5Kpi(esc(p.version),'D365 version')}${d5Kpi(p.legalEntities.length,'Legal entities',p.legalEntities.join(', '))}${d5Kpi(p.featuresOn.length,'Features switched on')}${d5Kpi(p.numberSequences.ok,'Number sequences',`${p.numberSequences.missing.length} missing`)}${d5Kpi(p.customisations.length,'Forms differ from standard')}</div>
   <div class="d5two"><div><div class="sidelabel">Features switched on</div>${p.featuresOn.map(f=>`<div class="d5li">${ico('check',13)} ${esc(f)}</div>`).join('')}</div><div><div class="sidelabel">Differences from standard found</div>${p.customisations.map(c=>`<div class="d5li">${ico('alert',13)} ${esc(c.form)}: ${esc(d5DiffText(c))}</div>`).join('')}</div></div>
   <div class="row end"><button class="btn" data-act="d5-fit-back">Back</button><button class="btn pri" data-act="d5-fit-run">${ico('target',15)} Run the standard library (${d5Tests().filter(t=>D5S().modules.includes(d5Proc(t.proc).module)).length} tests)</button></div></section>`}
function d5FitRunView(){const r=D5S().ui.running;const all=r?r.results:[];const done=r?r.done:0;
  return `<section class="panel"><div class="between"><h2>Running the standard library</h2><span class="faint sm">${done} of ${all.length}</span></div><div class="d5bar"><i style="width:${all.length?Math.round(done/all.length*100):0}%"></i></div>
   <div class="d5live">${all.slice(0,done).reverse().slice(0,8).map(x=>`<div class="d5lr"><span class="d5cause ${D5_CAUSE[x.cause][1]}">${D5_CAUSE[x.cause][0]}</span><b>${esc(x.id)}</b><span class="grow">${esc(x.name)}</span></div>`).join('')}</div></section>`}
function d5FitReport(){const s=D5S();const f=s.fit;if(!f)return d5FitConnect();const tot=f.results.length;const ok=f.counts.ok;const pct=tot?Math.round(ok/tot*100):0;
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

function d5ImpactView(){const s=D5S();const I=d5Impact();const v=I.verdict;
  return `<section class="panel d5verdict d5v-${v[0]}"><div class="grow"><span class="faint xs">Update readiness · ${esc(I.upd.name)}</span><h2>${esc(v[1])}</h2><p class="sm">${esc(v[2])}</p><span class="faint xs">Profile: ${esc(I.profile.name)} · inputs fingerprint <code>${esc(I.fp)}</code></span></div>
    <div class="col">${I.n('mapped')?`<button class="btn pri" data-act="d5-imp-run">${ico('target',15)} Run affected tests on the updated sandbox</button>`:''}</div></section>
   <div class="d5note">${ico('alert',14)} <span>${esc(I.upd.note)}</span></div>
   ${!d5Profile()?`<div class="d5note">${ico('target',14)} <span>No system profile yet, so feature-based items can’t be ruled out. <button class="d5link" data-act="d5-goto" data-v="fit">Run the Fit Check discovery</button> for an exact answer.</span></div>`:''}
   <div class="d5kpis">${Object.keys(D5_IMP).map(k=>d5Kpi(I.n(k),D5_IMP[k][0])).join('')}</div>
   <section class="panel"><h2>Every item and why</h2>${I.rows.map(r=>`<div class="d5imp"><span class="d5ilab ${D5_IMP[r.label][1]}">${D5_IMP[r.label][0]}</span><div class="grow"><b>${esc(r.it.title)}</b><div class="faint xs">${esc(r.it.type)} · ${esc(D5.modules.find(m=>m.id===r.it.module).mono)} · ${esc(r.reason)}</div>
     ${r.tests.length?`<div class="d5tests">${r.tests.map(t=>`<span class="d5t">${esc(t.id)} · ${esc(t.name)}</span>`).join('')}</div>`:''}</div>
     ${r.label==='confirmed'?(r.accepted?`<span class="d5ok">${ico('check',13)} Accepted</span>`:`<button class="btn sm" data-act="d5-imp-accept" data-v="${r.it.id}">Accept and update tests</button>`):r.label==='possible'?`<button class="btn sm" data-act="d5-imp-review" data-v="${r.it.id}">Reviewed: not affected</button>`:''}</div>`).join('')}</section>
   <section class="panel"><h2>How each label is decided</h2><div class="d5rules">
    <div><b>Not affected</b> the module isn’t in scope, a feature isn’t switched on, or the item touches nothing you use.</div><div><b>Mapped</b> a reviewed mapping links the item to forms your tests use.</div><div><b>Possible</b> only a keyword match, or a feature not yet discovered; a person reviews it.</div><div><b>Confirmed / Checked</b> the affected tests ran on the updated sandbox and failed / passed.</div></div></section>`}
function d5FeedView(){const f=D5S().feed;return `<section class="panel"><div class="between"><h2>Change feed</h2><span class="faint xs">Every change to your engine knowledge, newest first. Nothing changes silently.</span></div>${f.length?f.map(x=>`<div class="d5feed"><span class="d5fk">${esc(x.kind)}</span><div class="grow">${esc(x.text)}<div class="faint xs">${esc(new Date(x.at).toLocaleString())}${x.by?` · ${esc(x.by)}`:''}${x.src?` · ${esc(x.src)}`:''}</div></div></div>`).join(''):`<div class="d5empty">${ico('clock',26)}<p class="faint">Nothing yet. Approvals, Fit Checks and impact runs appear here.</p></div>`}</section>`}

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
document.addEventListener('click',e=>{const a=e.target.closest('[data-act^="d5-"]');if(!a)return;e.stopImmediatePropagation();e.preventDefault();const s=D5S();const act=a.dataset.act,v=a.dataset.v;
  switch(act){
   case 'd5-proc':s.ui.proc=v;break;
   case 'd5-goto':st.hubTab=v;break;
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
  if(t.dataset.d5==='conn'){s.ui.conn[t.dataset.v]=t.value;s.ui.connErr='';save();return}
  if(t.dataset.d5==='owner'){const r=s.rules.find(x=>x.id===t.dataset.v);if(r){r.owner=t.value.trim();save()}}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='d5RuleText'||t.id==='d5RuleSrc'){const s=D5S();s.ui.draft=s.ui.draft||{};s.ui.draft[t.id==='d5RuleText'?'text':'src']=t.value}
  if(t.dataset&&t.dataset.d5==='owner'){const r=D5S().rules.find(x=>x.id===t.dataset.v);if(r)r.owner=t.value.trim()}});
