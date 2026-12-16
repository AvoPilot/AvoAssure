/* ===== ext26: Admin panel and the business-user flow (D365 edition) =====
   Admins (a separate sign-in on the same address, #admin) run the platform:
     1 Knowledge Hub: business specs and rules + live D365 configuration (standard D365 knowledge is built in)
     2 Overview: connect D365, Fit Check runs headless, readiness by business process, release impact
     3 User management (Admin, Expert)  4 Versions and audit  5 Bring your own LLM  6 RSAT migration
   Experts create a project, pick modules, and go through Plan, Author, Execute and Insights.
   Test data is asked for in Author; values come from the D365 APIs and are checked before use.
   Secrets (client secret, test password, LLM key) are held in memory only. */
ROLES.expert={label:'Expert',c:'4A4FE0',auth:'owner',perms:PERMS.map(p=>p[1]).filter(p=>!['audit.view','admin.users'].includes(p))};
const D7_MODS=[{id:'fin',name:'Finance',d:'General ledger, journals and period close',procs:['R2R']},{id:'scm',name:'Supply Chain Management',d:'Sales and purchase orders, inventory and invoicing',procs:['O2C','P2P']},
 {id:'sales',name:'Sales',d:'Leads, opportunities and quotes',procs:['L2O']},{id:'cs',name:'Customer Service',d:'Cases and resolution',procs:['C2R']}];
const D7_ADM=[['ov','grid','Overview'],['kh','layers','Knowledge Hub'],['users','user','User management'],['ver','clock','Versions and audit'],['llm','spark','Bring your own LLM'],['rsat','import','RSAT migration']];
const D7_STATUS={ok:['Ready','d7s-ok'],custom:['Ready · adapted','d7s-ok'],data:['Needs test data','d7s-warn'],config:['Needs setup','d7s-warn'],blocked:['Blocked','d7s-bad'],avo:['Avo to fix','d7s-warn']};
let d7LlmKey='';let d7NotesTimer=0;
const d7Pct=(a,b)=>b?Math.round(a/b*100):0;

/* ---------- roles: Admin and Expert in the D365 edition; the full edition keeps its own roles ---------- */
function d7ApplyRoles(){if(typeof st==='undefined'||!st||!st.users)return;const d=!edAll();
  if(!st.users.some(u=>u.d7only))st.users.push({id:'u0',name:'Avo Admin',email:'admin@contoso.com',roles:['admin'],title:'Platform administrator',status:'active',pw:'__demo__',last:null,d7only:true,allRoles:['admin'],d7roles:['admin']});
  st.users.forEach(u=>{if(!u.allRoles)u.allRoles=u.roles.slice();if(!u.d7roles)u.d7roles=u.id==='u1'?['expert']:u.allRoles.includes('admin')?['admin']:['expert'];const want=(d?u.d7roles:u.allRoles);if(u.roles.join()!==want.join())u.roles=want.slice()});
  ROLES.admin.label=d?'Admin':'Administrator'}
function avoEdition(e){st.edition=e==='all'?'all':'d365';d7ApplyRoles();save();render()}

/* ---------- sign-in: one address, a separate administrator sign-in ---------- */
function renderLogin(){d7ApplyRoles();renderLoginBase26();if(edAll())return;const L=loginState;if(L.admin===undefined)L.admin=/admin/i.test(location.hash||'');
  const card=document.querySelector('#auth .lg-card');if(!card)return;const h=card.querySelector('h2');const p=h&&h.nextElementSibling;
  if(L.admin){card.classList.add('d7admlg');if(h)h.innerHTML=`${ico('shield',20)} Administrator sign-in`;if(p)p.textContent='Manage the Knowledge Hub, the Dynamics 365 connection, users and AI settings.'}
  card.querySelectorAll('.dac').forEach(b=>{const u=userById(b.dataset.v);if(!u||u.roles.includes('admin')!==!!L.admin)b.remove()});
  const sw=document.createElement('div');sw.className='d7lgsw';sw.innerHTML=L.admin?`<button class="linkbtn" data-act="d7-lg-user">Back to the user sign-in</button>`:`<button class="linkbtn" data-act="d7-lg-admin">${ico('shield',13)} Administrator sign-in</button>`;card.appendChild(sw)}
function d7IsAdmin(u){u=u||me();return !edAll()&&!!u&&u.roles.includes('admin')}
function startSession(u,method){d7ApplyRoles();const L=loginState;
  if(!edAll()&&L.admin&&!u.roles.includes('admin')){L.err='This account doesn’t have admin rights. Use the user sign-in.';L.busy=false;audit('Admin sign-in refused',u.email,null,u.name);save();renderLogin();return}
  if(st.draft)st.draft.owner=u.name;startSessionBase26(u,method);if(edAll())return;if(d7IsAdmin(u)){st.view='admin';audit('Admin sign-in',method,null,u.name);save();render()}}

/* ---------- top bar: admins see only their console; experts see the four stages ---------- */
function renderTop(){d7ApplyRoles();const d=!edAll();const adm=d7IsAdmin();
  if(adm&&!['admin','migrate'].includes(st.view))st.view='admin';
  renderTopBase26();document.body.classList.toggle('d7admin',adm);document.body.classList.toggle('d7ed',d&&!adm);document.body.classList.toggle('d7flow',false);
  ['hubBtn','migBtn'].forEach(id=>{const b=document.getElementById(id);if(b)b.style.display=d?'none':''});const eb=document.getElementById('engBtn');if(eb&&d)eb.style.display='none';
  if(d&&!adm&&st.ws&&st.workspaces[st.ws]){const w=st.workspaces[st.ws];if(st.view==='plan')d7HubSources(w);if(st.view==='author')d7Accelerators(w)}
  if(!adm)return;const sg=document.getElementById('stages');if(sg)sg.innerHTML=st.view==='migrate'?`<button class="workbtn d7back" data-act="nav-admin">${ico('arrow',15)}<span>Back to the Admin panel</span></button>`:`<span class="d7console">${ico('shield',15)} Admin console</span>`;
  const uc=document.getElementById('userchip');const wb=uc&&uc.querySelector('.workbtn');if(wb)wb.remove()}

/* ---------- admin panel ---------- */
function viewAdmin26(){if(!can('admin.users'))return `<div class="panel empty"><h2>Admins only</h2><p class="faint">Ask an administrator for access.</p></div>`;const s=D5S();const tab=s.ui.adm||'ov';
  const body=({kh:d7KH,ov:d7Overview,users:d7Users,ver:d7Versions,llm:d7Llm,rsat:d7Rsat})[tab]||d7Overview;
  return `<div class="d7adm"><nav class="d7nav" aria-label="Admin panel"><div class="d7navh">${ico('shield',16)} Admin panel</div>${D7_ADM.map(([k,ic,l],i)=>`<button class="${tab===k?'on':''}" data-act="d7-adm" data-v="${k}"><span class="d7n">${i+1}</span>${ico(ic,16)}<span class="grow">${l}</span>${k==='ov'?d7OvBadge():''}</button>`).join('')}</nav><div class="d7body">${body()}</div></div>`}
function d7OvBadge(){const s=D5S();if(s.notesNew)return `<span class="d7dot" title="New release notes">new</span>`;if(!s.profile)return '';let n=0;try{const I=d5Impact();n=I.rows.filter(r=>(r.label==='confirmed'&&!r.accepted)||r.label==='mapped'||r.label==='possible').length}catch(e){}return n?`<span class="d7cnt">${n}</span>`:''}
function d7Head(t,sub,right){return `<div class="d7h"><div><h1>${t}</h1>${sub?`<p class="d6lede">${sub}</p>`:''}</div>${right||''}</div>`}

/* 1. Knowledge Hub: two inputs; standard D365 knowledge stays in the background */
function d7KH(){const s=D5S();const k=s.ui.khSub||'rules';const tests=d5Tests().length;const rules=s.rules.filter(r=>r.status==='active').length;const p=s.profile;const specs=d7Specs().length;
  const tab=(v,n,l,sub)=>`<button class="d7in ${k===v?'on':''}" data-act="d7-kh" data-v="${v}"><span class="d7n">${n}</span><span class="grow"><b>${l}</b><small>${sub}</small></span></button>`;
  return d7Head('Knowledge Hub',`Avo already knows standard Dynamics 365: ${D5.processes.length} business processes and ${tests} tests, engine ${D5_VERSION}. Add the two things that make your company different.`)+
   `<div class="d7ins">${tab('rules',1,'Business specs and rules',specs||rules?`${specs} specification${specs===1?'':'s'} · ${rules} active rule${rules===1?'':'s'}`:'None yet')}${tab('cfg',2,'Live D365 configuration',p?`Read from ${esc(p.name)} · ${esc(d6When(p.at))}`:'Not connected yet')}</div>`+
   (k==='rules'?d7SpecsView()+d5RulesView()
    :p?d6System():`<section class="panel d6empty">${ico('cog',26)}<div class="grow"><h2>Connect Dynamics 365 first</h2><p class="faint sm">Avo reads features, workflows and number sequences from your system when you connect it in Overview.</p></div><button class="btn pri" data-act="d7-adm" data-v="ov">Go to Overview</button></section>`)}

/* 2. Overview: connect, headless Fit Check, readiness, release impact */
function d7Overview(){const s=D5S();const p=s.profile;d7AutoNotes();
  if(s.ui.running||s.ui.lrun)return d7Head('Overview',`Running the Fit Check on ${esc(p?p.name:'your system')}. Tests run headless; nothing to do until it finishes.`)+`<section class="panel">${d5FitRunView()}</section>`;
  if(!p||(s.ui.sysEdit&&p.at===s.ui.sysEditAt))return d7Head('Overview','Connect your Dynamics 365. Avo reads its configuration, runs the standard tests with your business rules on it, and shows how ready each business process is.')+d7Connect();
  return d7Head('Overview','',`<div class="row">${s.fit?`<button class="btn sm" data-act="d7-rerun">${ico('target',14)} Run the Fit Check again</button>`:''}<button class="btn sm" data-act="d6-change">Change connection</button></div>`)+d6ConnBar().replace(/<button class="btn sm" data-act="d6-change">Change<\/button>/,'')+(s.ui.connErr?`<div class="d5warn">${ico('alert',14)} ${esc(s.ui.connErr)}</div>`:'')+d7Readiness()+d7Impact()}
function d7Connect(){return d6Connect().replace(/data-act="(d5l-discover|d5-fit-connect)"/,'data-act="d7-connect"').replace('Read the system','Connect and run the Fit Check').replace('Reading your system…','Connecting…').replace('<h2>Connect your Dynamics 365</h2>','<h2>Connect Dynamics 365</h2>')}
function d7Readiness(){const s=D5S();const f=s.fit;
  if(!f)return `<section class="panel d6empty">${ico('target',26)}<div class="grow"><h2>No Fit Check yet</h2><p class="faint sm">Run it to get a readiness score for each business process.</p></div><button class="btn pri" data-act="d7-rerun">Run the Fit Check</button></section>`;
  const R=f.results;const ready=R.filter(r=>r.cause==='ok'||r.cause==='custom').length;const pct=d7Pct(ready,R.length);const procs=[...new Set(R.map(r=>r.proc))];
  const why=rs=>{const c={};rs.forEach(r=>{if(r.cause!=='ok'&&r.cause!=='custom')c[r.cause]=(c[r.cause]||0)+1});const cu=rs.filter(r=>r.cause==='custom').length;const parts=Object.entries(c).map(([k,n])=>`${n} ${({data:'needs test data',config:'needs setup',blocked:'blocked',avo:'for Avo to fix'})[k]||k}`);if(cu)parts.push(`${cu} adapted to your customisations`);return parts.join(' · ')||'Every test works'};
  return `<section class="panel d7ready"><div class="d5ring" style="--p:${pct}"><div><b>${pct}%</b><span>ready</span></div></div><div class="grow"><span class="d5eyebrow">Readiness · ${esc(f.env)}</span><h2>${ready} of ${R.length} standard tests run on your system</h2>
     <p class="faint sm">${f.customisations.length?`${f.customisations.length} customisation${f.customisations.length===1?' is':'s are'} built into your tests automatically. `:''}${R.length-ready?`${R.length-ready} need${R.length-ready===1?'s':''} test data, setup or a fix before they can run.`:'Nothing else is needed.'}</p></div></section>
   <section class="panel"><h2>Business processes</h2><table class="d5tbl d7ptbl"><tbody>${procs.map(id=>{const rs=R.filter(r=>r.proc===id);const rd=rs.filter(r=>r.cause==='ok'||r.cause==='custom').length;const pp=d7Pct(rd,rs.length);
     return `<tr><td><b>${esc(d5Proc(id).name)}</b></td><td class="d6bar"><div class="d5mini"><i style="width:${pp}%"></i></div></td><td class="d7pp"><b>${pp}%</b></td><td><span class="d6st ${pp>=80?'d6st-ok':pp>=50?'d6st-map':'d6st-conf'}">${pp>=80?'Ready':pp>=50?'Needs attention':'Not ready'}</span></td><td class="faint sm">${esc(why(rs))}</td></tr>`}).join('')}</tbody></table></section>`}
function d7Impact(){const s=D5S();const W0=s.notesWatch||{urls:[]};const nn=s.notesNew;
  return `<div class="d7sec"><h2>Release impact</h2><span class="faint xs">${W0.urls.length?`Watching ${W0.urls.length} Microsoft Learn release-notes page${W0.urls.length===1?'':'s'}${W0.last?` · checked ${esc(d6When(W0.last))}`:''}`:'Add the release-notes page to watch, or paste notes'}</span><span class="grow"></span>
     ${W0.urls.length?`<button class="btn sm" data-act="d7-notes-check" ${s.ui.nwBusy?'disabled':''}>${ico('route',14)} ${s.ui.nwBusy?'Checking…':'Check now'}</button>`:''}<button class="btn sm" data-act="d7-notes-edit">${ico('cog',14)} Release notes source</button></div>
   ${nn?`<div class="d7new">${ico('zap',16)}<div class="grow"><b>New release notes: ${esc(nn.name)}</b><span class="sm"> · ${nn.items} change${nn.items===1?'':'s'}, ${nn.affect} touch${nn.affect===1?'es':''} your processes</span></div><button class="btn sm" data-act="d7-notes-seen">Got it</button></div>`:''}
   ${s.ui.nwEdit?`<section class="panel"><h2>Release notes source</h2><p class="faint sm">Avo fetches these Microsoft Learn pages through the Avo agent on this PC, checks them when you open Overview, and tells you when something new appears.</p>
     ${W0.urls.map((u,i)=>`<div class="d5li">${ico('book',13)} <span class="grow">${esc(u)}</span><button class="d5link" data-act="d7-notes-del" data-v="${i}">Remove</button></div>`).join('')}
     <div class="row"><input class="field grow" id="d7NotesUrl" placeholder="https://learn.microsoft.com/…/whats-new-…"><button class="btn pri" data-act="d7-notes-add">Add and check</button></div>${s.ui.notesErr?`<div class="d5warn">${ico('alert',14)} ${esc(s.ui.notesErr)}</div>`:''}</section>`:''}
   <div class="d7imp">${d6ImpactView()}</div>`}
async function d7NotesCheck(){const s=D5S();const W0=s.notesWatch||{urls:[]};if(!W0.urls.length)return;if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge()){s.ui.notesErr='Start the Avo live recorder on this PC to check release notes.';return}
  s.ui.nwBusy=true;render();let found=null;
  for(const u of W0.urls){const r=await bridge('/d365/notes',{url:u},60000).catch(x=>({ok:false,reason:x.message}));if(!r||!r.ok){s.ui.notesErr=(r&&r.reason)||'The live recorder didn’t answer.';continue}
    const up=d5NotesToUpdate(r.title||'Release notes',r.url,r.items);const old=(s.impact.sources||[]).find(x=>x.id===up.id);const sig=up.items.map(i=>i.title).join('|');
    if(!old||old.items.map(i=>i.title).join('|')!==sig){d5AddUpdate(up);const I=d5Impact();found={name:up.name,items:up.items.length,affect:I.rows.filter(x=>x.label!=='none').length,at:new Date().toISOString()};audit('Release notes',`New release notes: ${up.name} (${up.items.length} changes)`)}else s.ui.notesErr=''}
  W0.last=new Date().toISOString();s.notesWatch=W0;if(found){s.notesNew=found;s.ui.notesErr=''}s.ui.nwBusy=false;save();render()}
function d7AutoNotes(){const s=D5S();const W0=s.notesWatch;if(!W0||!W0.urls.length||s.ui.nwBusy||d7NotesTimer)return;const age=W0.last?Date.now()-new Date(W0.last).getTime():Infinity;if(age<6*3600e3)return;d7NotesTimer=setTimeout(()=>{d7NotesTimer=0;d7NotesCheck()},50)}

/* runs: refresh the admin view while the Fit Check runs; use the result for projects when it finishes */
function d7AcceptFit(){const s=D5S();const f=s.fit;if(!f||s.ui.accepted===f.fp)return;f.customisations.forEach(c=>{const key=d5Hash(c);if(!s.layer.diffs.some(d=>d.key===key))s.layer.diffs.push({...c,key,base:D5_VERSION,approvedBy:typeof who==='function'?who():'',at:new Date().toISOString()})});
  f.results.forEach(r=>{if(r.cause==='ok')s.know[r.step]=s.know[r.step]==='customised'?'customised':'verified';if(r.cause==='custom')s.know[r.step]='customised'});s.ui.accepted=f.fp;
  d5Feed('Customer layer',`Fit Check ${f.fp} on ${f.env}: readiness ${d7Pct(f.results.filter(r=>r.cause==='ok'||r.cause==='custom').length,f.results.length)}%, ${f.customisations.length} customisations recorded`,f.env);audit('Fit Check',`Readiness from Fit Check ${f.fp} on ${f.env}`)}
function d5Run(){const s=D5S();const res=d5FitRun(s.profile,s.modules);s.ui.running={results:res.results,done:0,full:res};render();
  const tick=()=>{const r=s.ui.running;if(!r)return;r.done++;if(r.done>=r.results.length){s.fit=r.full;s.ui.running=null;s.ui.fitStep='report';d5Feed('Fit Check',`Fit Check on ${r.full.env}: ${r.full.counts.ok} of ${r.full.results.length} tests work as-is (fingerprint ${r.full.fp})`,r.full.env);if(!edAll())d7AcceptFit();save()}
    if((st.view==='hub'&&st.hubTab==='fit')||st.view==='admin')render();if(s.ui.running)setTimeout(tick,st.d5fast?0:140)};setTimeout(tick,st.d5fast?0:200)}
function d5LiveFinish(w, run){d5LiveFinishBase26(w,run);if(!edAll()&&D5S().fit){d7AcceptFit();save();if(st.view==='admin')render()}}
setInterval(()=>{if(typeof st==='undefined'||!st||st.view!=='admin'||!st.session)return;const s=D5S();if(!s.ui.lrun)return;const a=document.activeElement;if(a&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return;render()},1500);

/* 3. User management */
function d7Users(){const s=D5S();const ed=s.ui.uedit;const self=me();const adm=st.users.filter(u=>u.roles.includes('admin')&&u.status==='active').length;const del=s.ui.udel;
  const role=(id,v)=>`<select class="field d7sel" ${id?`data-d7u="${id}"`:'id="d7NewRole"'}>${[['expert','Expert'],['admin','Admin']].map(([k,l])=>`<option value="${k}" ${v===k?'selected':''}>${l}</option>`).join('')}</select>`;
  return d7Head('User management','Admins run the platform. Experts create projects and test through Plan, Author, Execute and Insights.')+
   `<section class="panel"><h2>Add a user</h2><div class="d7form"><input class="field" id="d7NewName" placeholder="Full name"><input class="field" id="d7NewEmail" type="email" placeholder="name@company.com">${role('','expert')}<button class="btn pri" data-act="d7-u-add">${ico('plus',15)} Add user</button></div></section>
   <section class="panel"><h2>Users <span class="faint sm">${st.users.length}</span></h2><table class="d5tbl d7utbl"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>${st.users.map(u=>{const me_=self&&u.id===self.id;const r=u.roles.includes('admin')?'admin':'expert';
     if(ed===u.id)return `<tr class="d7edit"><td><input class="field" id="d7EdName" value="${esc(u.name)}"></td><td><input class="field" id="d7EdEmail" value="${esc(u.email)}"></td><td>${role(u.id,r)}</td><td><select class="field d7sel" id="d7EdStatus">${['active','disabled'].map(x=>`<option ${u.status===x?'selected':''}>${x}</option>`).join('')}</select></td><td class="d7act"><button class="btn sm pri" data-act="d7-u-save" data-v="${u.id}">Save</button><button class="btn sm" data-act="d7-u-cancel">Cancel</button></td></tr>`;
     return `<tr data-uid="${u.id}"><td>${avatar(u,26)} <b>${esc(u.name)}</b>${me_?' <span class="faint xs">you</span>':''}</td><td class="faint sm">${esc(u.email)}</td><td><span class="d7role d7r-${r}">${r==='admin'?'Admin':'Expert'}</span></td><td class="sm">${esc(u.status)}</td>
      <td class="d7act"><button class="btn sm" data-act="d7-u-edit" data-v="${u.id}">Modify</button>${me_||(r==='admin'&&adm<=1)?'':del===u.id?`<button class="btn sm d7danger" data-act="d7-u-del2" data-v="${u.id}">Confirm delete</button>`:`<button class="btn sm" data-act="d7-u-del" data-v="${u.id}">Delete</button>`}</td></tr>`}).join('')}</tbody></table></section>`}

/* 4. Versions and audit */
const D7_SNAPKINDS=['Rules','Customer layer','Release impact','Discovery'];
function d5Feed(kind, text, src){d5FeedBase26(kind,text,src);if(!edAll()&&D7_SNAPKINDS.includes(kind))d7Snap(`${kind}: ${text}`)}
function d7Snap(what){const s=D5S();s.versions=s.versions||[];const data={rules:s.rules,cfgSet:s.cfgSet||{},diffs:s.layer.diffs,know:s.know};const fp=d5Hash(data);if(s.versions[0]&&s.versions[0].fp===fp)return;
  const v=(s.versions[0]?s.versions[0].v:0)+1;s.versions.unshift({v,at:new Date().toISOString(),by:typeof who==='function'?who():'',what:String(what).slice(0,200),fp,data:JSON.parse(JSON.stringify(data))});if(s.versions.length>60)s.versions.length=60}
function d7Versions(){const s=D5S();const V=s.versions||[];const q=(s.ui.aq||'').toLowerCase();const A=(st.audit||[]).filter(r=>!q||`${r.user} ${r.action} ${r.detail} ${r.ws}`.toLowerCase().includes(q)).slice(0,200);const sub=s.ui.verSub||'ver';
  return d7Head('Versions and audit','Every change to your knowledge is versioned and can be restored. Every sign-in, change and approval is in the audit log.')+
   `<nav class="d5subnav"><button class="${sub==='ver'?'on':''}" data-act="d7-ver" data-v="ver">${ico('layers',14)} Knowledge versions <span class="d5tc">${V.length}</span></button><button class="${sub==='audit'?'on':''}" data-act="d7-ver" data-v="audit">${ico('clock',14)} Audit log <span class="d5tc">${(st.audit||[]).length}</span></button></nav>`+
   (sub==='ver'?`<section class="panel"><p class="faint sm">Engine ${D5_VERSION} · a version is saved each time business rules, live configuration, customisations or release knowledge change.</p>${V.length?`<table class="d5tbl d7vtbl"><thead><tr><th>Version</th><th>When</th><th>Who</th><th>What changed</th><th></th></tr></thead><tbody>${V.map((x,i)=>`<tr><td><b>v${x.v}</b>${i===0?' <span class="d6st d6st-ok">Current</span>':''}</td><td class="faint sm">${esc(d6When(x.at))}</td><td class="sm">${esc(x.by)}</td><td class="sm">${esc(x.what)}</td><td>${i?`<button class="btn sm" data-act="d7-restore" data-v="${x.v}">Restore</button>`:''}</td></tr>`).join('')}</tbody></table>`:'<p class="faint sm">No versions yet. They start when you add business rules or connect Dynamics 365.</p>'}</section>`
   :`<section class="panel"><div class="row"><input class="field grow" id="d7Aq" placeholder="Filter by person, action or detail" value="${esc(s.ui.aq||'')}"><button class="btn sm" data-act="d7-audit-csv">${ico('dl',14)} Export CSV</button></div><table class="d5tbl d7atbl"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr></thead><tbody>${A.map(r=>`<tr><td class="faint sm nowrap">${esc(d6When(r.at))}</td><td class="sm">${esc(r.user)}</td><td class="sm"><b>${esc(r.action)}</b></td><td class="sm">${esc(r.detail)}${r.ws?` <span class="faint xs">· ${esc(r.ws)}</span>`:''}</td></tr>`).join('')}</tbody></table></section>`)}

/* 5. Bring your own LLM: settings saved, key in memory only */
const D7_LLM=[['anthropic','Anthropic','https://api.anthropic.com','claude-sonnet-5-5'],['openai','OpenAI','https://api.openai.com/v1','gpt-4o'],['azure','Azure OpenAI','https://your-resource.openai.azure.com','deployment name'],['compatible','OpenAI-compatible (self-hosted)','https://llm.yourcompany.com/v1','model name']];
function d7LlmCfg(){const s=D5S();return s.llm||(s.llm={provider:'anthropic',endpoint:'',model:'',enabled:false})}
function d7LlmReady(){const c=d7LlmCfg();return !!(c.enabled&&c.model&&d7LlmKey)}
function d7Llm(){const s=D5S();const c=d7LlmCfg();const P=D7_LLM.find(x=>x[0]===c.provider)||D7_LLM[0];const t=s.ui.llmTest;
  return d7Head('Bring your own LLM','Use your company’s own model and contract. Avo sends it only the words a user types; it never sends business data, and every test-data value still comes from the Dynamics 365 APIs.')+
   `<section class="panel"><div class="d5form"><label><span>Provider</span><select class="field" data-d7="llm" data-v="provider">${D7_LLM.map(([k,l])=>`<option value="${k}" ${c.provider===k?'selected':''}>${l}</option>`).join('')}</select></label>
     <label><span>Endpoint</span><input class="field" data-d7="llm" data-v="endpoint" value="${esc(c.endpoint)}" placeholder="${esc(P[2])}"></label><label><span>Model</span><input class="field" data-d7="llm" data-v="model" value="${esc(c.model)}" placeholder="${esc(P[3])}"></label>
     <label><span>API key</span><input class="field" id="d7LlmKey" type="password" placeholder="${d7LlmKey?'Entered · kept in memory only':'Kept in memory only, never saved'}"></label></div>
    <label class="d5bp"><input type="checkbox" data-d7="llm" data-v="enabled" ${c.enabled?'checked':''}> Use this model to understand test-data requests that Avo’s built-in rules don’t recognise</label>
    ${t?`<div class="${t.ok?'d6res ok':'d5warn'}">${ico(t.ok?'check':'alert',15)} ${esc(t.ok?`Connected to ${t.model||c.model} · answered in ${t.ms} ms`:t.reason)}</div>`:''}
    <div class="row end"><button class="btn" data-act="d7-llm-test" ${s.ui.llmBusy?'disabled':''}>${s.ui.llmBusy?'Testing…':'Test connection'}</button><button class="btn pri" data-act="d7-llm-save">Save</button></div></section>
   <section class="panel d7note"><h2>What the model is used for</h2><ul class="sm"><li>Turning a free-form request in Author, such as “we need two more buyers”, into a data request Avo understands.</li><li>Never for pass or fail decisions, never to invent test data, never with customer records.</li><li>The key stays in memory on this page. After a reload, enter it again; on the Avo agent it is passed as an environment variable.</li></ul></section>`}
async function d7LlmCall(path,extra){const c=d7LlmCfg();if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge())return {ok:false,reason:'Start the Avo live recorder on this PC: it calls the model from inside your network.'};
  return bridge(path,{provider:c.provider,endpoint:c.endpoint,model:c.model,key:d7LlmKey,...(extra||{})},45000).catch(x=>({ok:false,reason:x.message}))}

/* 6. RSAT migration */
function d7Rsat(){return d7Head('RSAT migration','Move Regression Suite Automation Tool suites into an Avo project: readiness report, import and a side-by-side pilot.')+`<section class="panel d6empty">${ico('import',26)}<div class="grow"><h2>Bring your RSAT suites</h2><p class="faint sm">From Azure DevOps or RSAT files. Imported tests land in the project you choose.</p></div><button class="btn pri" data-act="nav-migrate">Open RSAT migration</button></section>`}

/* ---------- Author: ask for test data; values come from the D365 APIs ----------
   Works on any data table with a column Avo recognises (Customer account, Vendor account, Item number,
   Sales order). Records are read and checked in memory; only the values the columns need are written. */
const D7_COLS={cust:[/^customer( account| number| id)?$/i,{group:/^customer group$/i,currency:/^currency( code)?$/i}],
 vend:[/^vendor( account| number| id)?$/i,{group:/^vendor group$/i,currency:/^currency( code)?$/i}],
 item:[/^(item|product)( number| id)?$/i,{warehouse:/^warehouse( id)?$/i,site:/^site( id)?$/i}],
 so:[/^sales order( number| id)?$/i,{customer:/^customer( account)?$/i}]};
const D7_ONE={cust:'customer',vend:'vendor',item:'product',so:'sales order'};
function d7KeyCol(t,k){const c=t.cols.find(x=>D7_COLS[k][0].test(x.name));return c?c.name:''}
function d7Kinds(t){return Object.keys(D7_COLS).filter(k=>d7KeyCol(t,k))}
function d7Fill(t,row,k,r){row.v[d7KeyCol(t,k)]=String(r.id);Object.entries(D7_COLS[k][1]).forEach(([f,re])=>{const c=t.cols.find(x=>re.test(x.name)&&x.name!==d7KeyCol(t,k));if(c&&r[f]!=null&&r[f]!=='')row.v[c.name]=String(r[f])})}
const d7ExpCol=t=>(t.cols.find(c=>/^expected/i.test(c.name))||{}).name;
const d7IsNeg=(t,r)=>r.kind==='negative'||/blocked|refused|not allowed|on hold/i.test(String((r.v||{})[d7ExpCol(t)]||''));
function vData(w,A){let h=vDataBase26(w,A);const t=tbl(w,A.tblSel)||A.tables[0];if(edAll()||!t)return h;const K=d7Kinds(t);if(!K.length)return h;const s=D5S();const m=s.ui.tmsg&&s.ui.tmsg.t===t.id?s.ui.tmsg:null;
  const chips={cust:['Add 3 more customers','Add a customer on credit hold'],vend:['Add 2 vendors'],item:['Add 2 products with stock'],so:['Add 2 open sales orders']};const cs=[...K.flatMap(k=>chips[k]),'Check this data'];
  return h.replace('Synthetic data only</span>','Valid data from Dynamics 365</span>').replace(/placeholder="Ask [^"]*to change this data[^"]*"/,`placeholder="Ask for data, e.g. “${cs[0].toLowerCase()}”, or “add 3 negative rows”"`)
   .replace(/<div class="pchips">([\s\S]*?)<\/div>/,(x,inner)=>`<div class="pchips">${cs.map(c=>`<button class="chipbtn" data-act="t-ask" data-v="${c}">${c}</button>`).join('')}${inner}</div>${s.ui.tbusy?`<div class="d7tmsg">${ico('route',14)} Reading Dynamics 365…</div>`:m?`<div class="d7tmsg ${m.ok?'ok':'warn'}">${ico(m.ok?'check':'alert',14)} <span class="grow">${esc(m.text)}</span>${m.fix?`<button class="btn sm pri" data-act="d7-tfix">Replace them with valid records</button>`:''}</div>`:''}`)}
async function d7TableAsk(w,t,text){const s=D5S();let q=d6Parse(text);
  if(!q&&d7LlmReady()){const r=await d7LlmCall('/llm/intent',{text});if(r&&r.ok&&r.intent&&r.intent.kind){q=Object.assign({verb:'add',n:1,neg:false,grp:'',cur:''},r.intent);audit('LLM',`Request understood by ${d7LlmCfg().model}: “${String(text).slice(0,80)}”`,w)}}
  if(!q)return null;if(!s.profile)return {ok:false,text:'Your administrator hasn’t connected Dynamics 365 yet, so Avo can’t read valid records.'};const le=s.profile.le;
  if(q.verb==='check'){const K=d7Kinds(t);await d6LoadPools(K.includes('so')?[...new Set([...K,'cust'])]:K);const issues=[];let n=0;
    t.rows.forEach(r=>K.forEach(k=>{const val=String((r.v||{})[d7KeyCol(t,k)]||'');if(!val)return;n++;const rec=d6Pool[k].rows.find(x=>String(x.id)===val);const bad=rec?d6Bad(k,rec,le,d6Pool):[`Not found in ${s.profile.name}`];
      if(bad.length&&!(d7IsNeg(t,r)&&bad.every(b=>/^On hold/.test(b))))issues.push({row:r.id,k,val,why:bad.join(', ')})}));
    s.ui.tissues={t:t.id,list:issues};return issues.length?{ok:false,fix:true,text:`${issues.length} value${issues.length===1?'':'s'} can’t be used in Dynamics 365: ${issues.slice(0,3).map(x=>`${x.val} (${x.why})`).join('; ')}${issues.length>3?'…':''}`}:{ok:true,text:`All ${n} values in this table are valid in Dynamics 365.`}}
  const key=d7KeyCol(t,q.kind);if(!key)return {ok:false,text:`This table has no ${D6_SRC[q.kind].key.toLowerCase()} column. Choose a table that uses ${D6_SRC[q.kind].n.toLowerCase()}.`};
  await d6LoadPools(q.kind==='so'?['so','cust']:[q.kind]);const used=new Set(t.rows.map(r=>String((r.v||{})[key]||'')));
  const pool=d6Pool[q.kind].rows.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  let usable=pool.filter(r=>{const bad=d6Bad(q.kind,r,le,d6Pool);if(q.neg)return (r.hold||r.creditHold)&&!bad.filter(x=>!/^On hold/.test(x)).length;if(bad.length)return false;if(q.grp&&d6N(r.group)!==d6N(q.grp))return false;if(q.cur&&d6N(r.currency)!==d6N(q.cur))return false;return true}).filter(r=>!used.has(String(r.id)));
  if(q.neg)usable.sort((a,b)=>(b.creditHold?1:0)-(a.creditHold?1:0));const pick=usable.slice(0,q.verb==='replace'?1:q.n);const one=D7_ONE[q.kind];const live=!!d6Pool[q.kind].live;const at=new Date().toISOString();
  if(!pick.length)return {ok:false,text:`No more valid ${one}s found in Dynamics 365.`};
  const base=(t.rows.find(r=>r.kind==='positive')||t.rows[0]||{v:Object.fromEntries(t.cols.map(c=>[c.name,'']))});const ex=d7ExpCol(t);
  if(q.verb==='replace'){const row=t.rows.find(r=>r.kind==='positive')||t.rows[0];if(!row)return {ok:false,text:'This table has no row to replace.'};d7Fill(t,row,q.kind,pick[0]);row.d6={kind:q.kind,id:pick[0].id,at,live};t.updated=now();return {ok:true,text:`The ${one} in the first row now comes from Dynamics 365.`}}
  pick.forEach(r=>{const row={id:uid(),kind:q.neg?'negative':'positive',v:{...base.v},d6:{kind:q.kind,id:r.id,at,live}};if(ex)row.v[ex]=q.neg?`Blocked: the ${one} is on hold`:(base.kind==='positive'?base.v[ex]:'');d7Fill(t,row,q.kind,r);t.rows.push(row)});t.updated=now();
  const n=pick.length;d5Feed('Test data',`${n} ${one}${n===1?'':'s'} added to “${t.name}” from ${s.profile.name}`,s.profile.name);
  return {ok:true,text:`${n} ${one}${n===1?'':'s'} added from Dynamics 365${q.neg?' for a negative test':''}${n<q.n&&q.verb!=='replace'?` (${q.n-n} fewer than asked: no more valid ${one}s)`:''}.`}}
function d7Fix(w){const s=D5S();const T=s.ui.tissues;const t=T&&tbl(w,T.t);if(!t)return 0;const le=s.profile.le;let n=0;
  T.list.forEach(x=>{const row=t.rows.find(r=>r.id===x.row);if(!row)return;const key=d7KeyCol(t,x.k);const used=new Set(t.rows.map(r=>String((r.v||{})[key]||'')));const rec=(d6Pool[x.k]||{rows:[]}).rows.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))).find(r=>!used.has(String(r.id))&&!d6Bad(x.k,r,le,d6Pool).length);if(!rec)return;d7Fill(t,row,x.k,rec);row.d6={kind:x.k,id:rec.id,at:new Date().toISOString(),live:!!d6Pool[x.k].live};n++});
  s.ui.tissues=null;if(n)t.updated=now();return n}

/* ---------- Knowledge Hub → Build understanding ----------
   The admin's Knowledge Hub reaches every expert's workspace as three sources, read by Build understanding
   like any document: standard D365 processes for the workspace's applications, the active business rules,
   and the live D365 configuration. A source is refreshed (and read again) only when its content changes. */
function d7Mods(w){return D5.modules.filter(m=>(w.apps||[]).includes(m.app)).map(m=>m.id)}
function d7HubTexts(w){const s=D5S();const mods=d7Mods(w);if(!mods.length)return [];const out=[];
  let procs=D5.processes.filter(p=>mods.includes(p.module));const pn=((w.process||'')+' '+(w.name||'')).toLowerCase();const hit=procs.filter(p=>pn.includes(p.name.toLowerCase()));if(hit.length)procs=hit;
  out.push(['std','Standard Dynamics 365 processes',procs.map(p=>`${p.name} is a standard Dynamics 365 business process (${p.risk} risk). `+p.steps.map((x,i)=>`Step ${i+1}: ${x.n} on the ${x.form} page${x.action?`, using ${x.action}`:''}.${x.fields.length?` The fields are ${x.fields.join(', ')}.`:''}`).join(' ')).join('\n\n')]);
  const R=s.rules.filter(r=>r.status==='active');if(R.length)out.push(['rules','Business rules',R.map(r=>`${r.quote.trim().replace(/\.?$/,'.')} (${r.id}, owner ${r.owner}, source ${r.source}.)`).join('\n')]);
  const p=s.profile;if(p){const L=[`The system under test is ${p.name}, legal entity ${p.le||'not set'}.`];if(p.legalEntities&&p.legalEntities.length)L.push(`Legal entities: ${p.legalEntities.join(', ')}.`);
    if((p.featuresOn||[]).length)L.push(`Features switched on: ${p.featuresOn.join(', ')}.`);if((p.featuresOff||[]).length)L.push(`Features switched off: ${p.featuresOff.join(', ')}.`);
    const wf=p.workflows&&p.workflows.poApproval;if(wf)L.push(`Purchase orders from ${d5Fmt(wf.threshold,wf.currency)} need approval by ${wf.approvers.join(' and ')}.`);(p.wfList||[]).filter(x=>x.active).forEach(x=>L.push(`The workflow ${x.name} is active.`));
    if(p.numberSequences&&p.numberSequences.missing.length)L.push(`Number sequences not set up: ${p.numberSequences.missing.join(', ')}.`);
    s.layer.diffs.forEach(d=>L.push(d.kind==='required-field'?`On ${d.form}, the field ${d.field} is required in this system.`:d.kind==='renamed'?`On ${d.form}, the field ${d.field} is called ${d.now} in this system.`:d.kind==='missing-control'?`On ${d.form}, ${d.field} is not available in this system.`:`On ${d.form}: ${d.detail}.`));
    out.push(['cfg','Live D365 configuration',L.join(' ')])}
  return out}
function d7HubSources(w){if(!w||!w.sources)return 0;let n=0;d7HubTexts(w).forEach(([k,name,text])=>{const id='KH-'+k;let src=w.sources.find(x=>x.id===id);const sig=d5Hash(text);
    if(src&&src.sig===sig)return;if(!src){src={id,name:`Knowledge Hub · ${name}`,type:'Knowledge Hub',date:today(),statements:0,status:'unread',hubD7:k};w.sources.push(src)}else{src.status='unread';src.date=today()}
    src.text=text;src.sig=sig;src.statements=text.split(/[.\n]/).filter(x=>x.trim().length>8).length;n++});
  d7Specs().forEach(k=>{if(!w.sources.some(x=>x.hubKnow===k.id||x.id==='K'+k.id)){w.sources.push(hubSource(k));n++}});
  if(n)log(w,`Knowledge Hub: ${n} source${n===1?'':'s'} ready for Build understanding`);return n}

/* ---------- accelerators → Author's reusable library ----------
   The engine's ready-made tests, adapted by the Fit Check, business rules and live configuration, become
   reusable libraries for the workspace's applications, each with its own test-data table. Experts drag
   them into their test cases. Refreshed when the Fit Check, rules or customisations change. */
function d7Accelerators(w){if(!w||edAll())return 0;const s=D5S();if(!s.fit||!s.profile)return 0;const mods=d7Mods(w);if(!mods.length)return 0;
  const procs=[...new Set(s.fit.results.map(r=>r.proc))].filter(id=>mods.includes(d5Proc(id).module));if(!procs.length)return 0;
  const keep=s.ui.bprocs;s.ui.bprocs=procs;const P=d5Plan();s.ui.bprocs=keep;if(!P||!P.cases.length||(w.d7acc&&w.d7acc.fp===P.fp))return 0;
  const A=initAuthor(w);stdSignInLib(w);const first=!w.d7acc;
  P.cases.forEach(c=>{const name=c.name.replace(/^D365 /,'D365 · ');
    const groups=c.groups.map(g=>({id:'g'+uid(),name:g.name,desc:g.desc,steps:g.steps.map(x=>{const o={id:uid(),a:x.a,val:x.val||'',col:x.col||null};if(x.el)o.el=rmEl(w,x.el).id;if(x.opt)o.optional=true;return o})}));
    let L=A.libs.find(l=>l.d5acc===c.key);if(L){L.groups=groups;L.name=name}else{L={id:'L'+uid(),name,groups,d5acc:c.key};A.libs.push(L)}L.d5={fit:s.fit.fp,engine:D5_VERSION,cause:c.cause,notes:c.notes};
    let t=A.tables.find(x=>x.d5acc===c.key);if(!t){t={id:'T'+uid(),name:`${name} data`,cols:[],rows:[],src:'D365 engine',d5acc:c.key,updated:now()};A.tables.push(t)}
    t.cols=c.cols.map(n=>({name:n,type:/quantity|amount|price|debit|credit$|revenue|limit|ceiling/i.test(n)?'number':/date/i.test(n)?'date':'text'}));if(!t.rows.length)t.rows=c.rows.map(r=>({id:r.id,kind:/at the limit/.test(r.kind||'')?'edge':/^BR-/.test(r.kind||'')?'negative':'positive',v:r.v}));t.updated=now();L.table=t.id});
  w.d7acc={fp:P.fp,at:new Date().toISOString(),n:P.cases.length};
  log(w,`D365 accelerators: ${P.cases.length} ready-made tests in the reusable library, adapted by Fit Check ${s.fit.fp}`);save();return P.cases.length}


/* specifications: uploaded documents become organization knowledge; every workspace reads them in Build understanding */
const d7Specs=()=>(st.hubKnow||[]).filter(k=>k.scope==='org');
function d7SpecsView(){const S=d7Specs();const s=D5S();
  return `<section class="panel d7specs"><div class="between"><div><h2>Specifications</h2><p class="faint sm">Business specifications, process documents and policies. Every expert workspace reads them in Build understanding. Personal data is removed before they are stored.</p></div></div>
    <label class="d7drop ${s.ui.specBusy?'busy':''}" for="d7SpecFile">${ico('import',22)}<b>${s.ui.specBusy?'Reading…':'Drop or choose specification files'}</b><span class="faint sm">Word, PDF, text, Markdown or CSV</span><input type="file" id="d7SpecFile" multiple accept=".docx,.pdf,.txt,.md,.csv" hidden></label>
    ${S.length?`<div class="d7speclist">${S.map(k=>`<div class="d7spec">${ico('docs',16)}<div class="grow"><b>${esc(k.title)}</b><small class="faint">${k.rules} statements · ${esc(k.by||'')} · ${esc(String(k.at||''))}${k.redacted?` · ${k.redacted} personal data item${k.redacted===1?'':'s'} removed`:''}</small></div><button class="iconbtn" data-act="d7-spec-del" data-v="${k.id}" aria-label="Remove ${esc(k.title)}">${ico('trash',14)}</button></div>`).join('')}</div>`:''}</section>`}
async function d7FileText(f){const ext=(f.name.split('.').pop()||'').toLowerCase();
  if(ext==='pdf')return await pdfText(f);
  if(ext==='docx'){if(!window.JSZip)throw new Error('The Word reader isn’t loaded.');const z=await JSZip.loadAsync(await f.arrayBuffer());const xml=await z.file('word/document.xml').async('string');const d=new DOMParser().parseFromString(xml,'application/xml');const W_='http://schemas.openxmlformats.org/wordprocessingml/2006/main';return [...d.getElementsByTagNameNS(W_,'p')].map(p=>[...p.getElementsByTagNameNS(W_,'t')].map(t=>t.textContent).join('')).filter(x=>x.trim()).join('\n')}
  return await f.text()}
async function d7AddSpecs(files){const s=D5S();s.ui.specBusy=true;render();let n=0;const bad=[];
  for(const f of files){try{const raw=String(await d7FileText(f)||'').trim();if(raw.length<20){bad.push(f.name);continue}const red=redact(raw);const id=Date.now().toString(36)+n;
    const k={id,title:f.name.replace(/\.[^.]+$/,''),scope:'org',app:'',text:red.text,redacted:red.n,rules:red.text.split(/(?<=[.!?])\s+|\n+/).filter(x=>x.trim().length>6).length,at:now(),by:who(),file:f.name};
    st.hubKnow=st.hubKnow||[];st.hubKnow.unshift(k);n++;audit('Knowledge Hub',`Specification added: ${f.name}`);d7Snap(`Specification added: ${f.name}`)}catch(e){bad.push(f.name)}}
  s.ui.specBusy=false;save();render();toast(n?`${n} specification${n===1?'':'s'} added.${bad.length?` Couldn’t read ${bad.join(', ')}.`:''}`:`Couldn’t read ${bad.join(', ')}.`)}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='d7SpecFile'&&e.target.files.length){d7AddSpecs([...e.target.files]);e.target.value=''}},true);
document.addEventListener('dragover',e=>{if(e.target.closest&&e.target.closest('.d7drop'))e.preventDefault()},true);
document.addEventListener('drop',e=>{const d=e.target.closest&&e.target.closest('.d7drop');if(!d)return;e.preventDefault();if(e.dataTransfer.files.length)d7AddSpecs([...e.dataTransfer.files])},true);

/* Execute (experts, D365 edition): end-to-end flows in the left panel */
function xTree(w,X,mode){if(edAll()||mode==='ins')return xTreeBase26(w,X,mode);const all=X.lists;X.lists=all.filter(l=>!l.e2e);let h;try{h=xTreeBase26(w,X,mode)}finally{X.lists=all}return h+d7E2E(w,X)}
function d7E2E(w,X){const E=X.lists.filter(l=>l.e2e);const D=X.e2eDraft;const src=X.lists.filter(l=>!l.e2e);
  return `<div class="d7e2e"><div class="xth"><b>End-to-end</b><button class="xtb pri" data-act="d7-e2e-new" title="New end-to-end flow">${ico('plus',14)} E2E</button></div>
   ${D?`<div class="d7e2ed"><input class="field" id="d7E2EName" placeholder="e.g. Order to cash end to end" value="${esc(D.name)}"><small class="faint">Runs these lists one after another as one business flow; stops at the first failure.</small>
     ${src.map(l=>`<label class="d7e2ek"><input type="checkbox" data-d7="e2el" value="${l.id}" ${D.lists.includes(l.id)?'checked':''}> ${esc(l.name)} <em class="faint">${l.cases.length}</em></label>`).join('')||'<small class="faint">Add an execution list first.</small>'}
     <div class="row end"><button class="btn sm" data-act="d7-e2e-cancel">Cancel</button><button class="btn sm pri" data-act="d7-e2e-create" ${D.lists.length?'':'disabled'}>Create</button></div></div>`:''}
   ${E.map(l=>{const last=w.runs.find(r=>r.list===l.id&&r.kind!=='preflight');const s0=!last?'':last.state==='running'?'run':last.jobs.every(j=>j.state==='passed')?'ok':'bad';
     return `<div class="xlst d7e2el ${X.sel===l.id?'on':''}" data-act="x-sel" data-v="${l.id}"><span class="xli">${ico('flow',13)}</span><span class="grow">${esc(l.name)}<small class="faint">${l.e2e.length} list${l.e2e.length===1?'':'s'} · ${l.cases.length} test case${l.cases.length===1?'':'s'}</small></span>${s0?`<i class="xdot ${s0}"></i>`:''}<button class="iconbtn xmini" data-act="d7-e2e-del" data-v="${l.id}" title="Delete end-to-end flow">${ico('trash',13)}</button></div>`}).join('')}
   ${!E.length&&!D?`<div class="d7e2e0">${ico('flow',22)}<p class="faint sm">Chain execution lists into one business flow, for example order to cash from customer to payment, and run it end to end.</p></div>`:''}</div>`}
/* ---------- events ---------- */
window.addEventListener('click',async e=>{const a=e.target.closest&&e.target.closest('[data-act]');if(!a||typeof st==='undefined'||!st)return;const act=a.dataset.act,v=a.dataset.v;const stop=()=>{e.stopImmediatePropagation();e.preventDefault()};
  if(!st.session){if(act==='d7-lg-admin'||act==='d7-lg-user'){stop();loginState.admin=act==='d7-lg-admin';loginState.err='';try{history.replaceState(null,'',loginState.admin?'#admin':location.pathname+location.search)}catch(x){}renderLogin()}return}
  if(edAll())return;const s=D5S();
  if(['nav-hub','nav-engine','nav-migrate','nav-work'].includes(act)&&!d7IsAdmin()&&act!=='nav-work'){stop();toast('The Knowledge Hub and RSAT migration are managed by your administrator.');return}
  if(d7IsAdmin()&&['nav-plan','nav-stage','nav-work','nav-hub','nav-engine'].includes(act)){stop();st.view='admin';save();render();return}
  if(act==='nav-admin'){stop();if(!can('admin.users')){toast('Only admins can open the Admin panel.');return}st.view='admin';save();render();return}
  if(act==='d5-goto'&&st.view==='admin'){stop();if(v==='rules'){s.ui.adm='kh';s.ui.khSub='rules'}else if(v==='system'){s.ui.adm='kh';s.ui.khSub='cfg'}else s.ui.adm='ov';save();render();return}
  if((act==='t-prompt'||act==='t-ask')&&st.view==='author'){const w=W();const A=w&&w.author;const t=A&&(tbl(w,A.tblSel)||A.tables[0]);if(!t)return;const text=(act==='t-ask'?v:(document.getElementById('tPrompt')||{}).value||'').trim();
    if(!text||(!d6Parse(text)&&!d7LlmReady()))return;stop();s.ui.tbusy=true;s.ui.tmsg=null;render();let r=null;try{r=await d7TableAsk(w,t,text)}catch(x){r={ok:false,text:x.message}}s.ui.tbusy=false;
    if(!r){applyPrompt(w,t,text);save();render();return}s.ui.tmsg={t:t.id,...r};if(r.ok)log(w,`Test data: ${r.text}`);save();render();return}
  if(act==='build'&&!d7IsAdmin()&&st.ws&&st.workspaces[st.ws])d7HubSources(st.workspaces[st.ws]);
  if(!/^d7-/.test(act))return;stop();const by=who();const XW=st.ws&&st.workspaces[st.ws];const X7=XW&&XW.exec;
  switch(act){
   case 'd7-adm':s.ui.adm=v;s.ui.uedit=null;s.ui.udel=null;break;
   case 'd7-kh':s.ui.khSub=v;break;
   case 'd7-connect':{const c=s.ui.conn;s.ui.sysEdit=false;d6Pool={};
     if(c.mode==='live'){await d6LiveDiscover();if(!s.profile||!s.profile.live||s.ui.connErr){save();render();return}audit('Dynamics 365',`Connected ${s.profile.name} (${s.profile.url})`);save();render();await d5LiveRun();return}
     if(c.type==='production'){s.ui.connErr='Production is refused: the Fit Check creates and posts documents. Use a sandbox or UAT system.';break}s.ui.connErr='';
     s.profile=JSON.parse(JSON.stringify(D5_DEMO));s.profile.name=c.name||D5_DEMO.name;s.profile.le=c.le;s.profile.at=new Date().toISOString();d5Inscope().forEach(p=>p.steps.forEach(x=>{if((s.know[x.id]||'documented')==='documented')s.know[x.id]='observed'}));
     d5Feed('Discovery',`Connected ${s.profile.name}: ${s.profile.featuresOn.length} features on, ${s.profile.customisations.length} forms differ from standard`,s.profile.name);audit('Dynamics 365',`Connected ${s.profile.name}`);s.ui.fitStep='run';save();d5Run();return}
   case 'd7-rerun':if(s.profile&&s.profile.live){save();render();await d5LiveRun();return}s.ui.fitStep='run';save();d5Run();return;
   case 'd7-notes-edit':s.ui.nwEdit=!s.ui.nwEdit;break;
   case 'd7-notes-add':{const u=((document.getElementById('d7NotesUrl')||{}).value||'').trim();if(!/^https?:\/\/\S+$/i.test(u)){s.ui.notesErr='Enter the address of a Microsoft Learn release-notes page.';break}s.notesWatch=s.notesWatch||{urls:[]};if(!s.notesWatch.urls.includes(u))s.notesWatch.urls.push(u);s.notesWatch.last=null;s.ui.nwEdit=false;audit('Release notes',`Watching ${u}`);save();await d7NotesCheck();return}
   case 'd7-notes-del':{const W0=s.notesWatch;if(W0){const u=W0.urls.splice(+v,1)[0];audit('Release notes',`Stopped watching ${u}`)}break}
   case 'd7-notes-check':await d7NotesCheck();return;
   case 'd7-notes-seen':s.notesNew=null;break;
   case 'd7-u-add':{const n=(document.getElementById('d7NewName').value||'').trim(),em=(document.getElementById('d7NewEmail').value||'').trim(),r=document.getElementById('d7NewRole').value;
     if(!n||!/^\S+@\S+\.\S+$/.test(em)){toast('Enter a name and a valid email.');return}if(st.users.some(u=>u.email.toLowerCase()===em.toLowerCase())){toast('That email already has an account.');return}
     st.users.push({id:'u'+Date.now().toString(36),name:n,email:em,roles:[r],allRoles:[r==='admin'?'admin':'analyst'],d7roles:[r],title:r==='admin'?'Admin':'Expert',status:'active',pw:'__demo__',last:null});audit('User',`Added ${n} (${em}) as ${r==='admin'?'Admin':'Expert'}`);toast(`${n} added.`);break}
   case 'd7-u-edit':s.ui.uedit=v;s.ui.udel=null;break;
   case 'd7-u-cancel':s.ui.uedit=null;break;
   case 'd7-u-save':{const u=userById(v);if(!u)break;const r=document.querySelector(`[data-d7u="${v}"]`).value;const stv=document.getElementById('d7EdStatus').value;const admins=st.users.filter(x=>x.roles.includes('admin')&&x.status==='active'&&x.id!==u.id).length;
     if((r!=='admin'||stv!=='active')&&u.roles.includes('admin')&&!admins){toast('Keep at least one active admin.');return}
     const ch=[];const nn=document.getElementById('d7EdName').value.trim(),ne=document.getElementById('d7EdEmail').value.trim();if(nn&&nn!==u.name){ch.push(`name to ${nn}`);u.name=nn}if(ne&&ne!==u.email){ch.push(`email to ${ne}`);u.email=ne}
     const cur=u.roles.includes('admin')?'admin':'expert';if(r!==cur){ch.push(`role to ${r==='admin'?'Admin':'Expert'}`);u.d7roles=[r];u.roles=[r]}if(stv!==u.status){ch.push(`status to ${stv}`);u.status=stv}
     s.ui.uedit=null;if(ch.length)audit('User',`Changed ${u.name}: ${ch.join(', ')}`);break}
   case 'd7-u-del':s.ui.udel=v;break;
   case 'd7-u-del2':{const u=userById(v);if(!u||(me()&&u.id===me().id))break;st.users=st.users.filter(x=>x.id!==v);s.ui.udel=null;audit('User',`Deleted ${u.name} (${u.email})`);toast(`${u.name} deleted.`);break}
   case 'd7-ver':s.ui.verSub=v;break;
   case 'd7-restore':{const x=(s.versions||[]).find(y=>y.v===+v);if(!x)break;const d=JSON.parse(JSON.stringify(x.data));s.rules=d.rules;s.cfgSet=d.cfgSet;s.layer.diffs=d.diffs;s.know=d.know;audit('Version',`Restored knowledge version v${x.v}`);d7Snap(`Restored version v${x.v}`);toast(`Version v${x.v} restored.`);break}
   case 'd7-audit-csv':{const rows=[['When','Who','Action','Details','Project'],...(st.audit||[]).map(r=>[r.at,r.user,r.action,r.detail,r.ws])];const csv=rows.map(r=>r.map(c=>`"${String(c==null?'':c).replace(/"/g,'""')}"`).join(',')).join('\n');const b=new Blob([csv],{type:'text/csv'});const l=document.createElement('a');l.href=URL.createObjectURL(b);l.download='avo-audit.csv';l.click();audit('Audit','Exported the audit log');break}
   case 'd7-llm-save':{const k=(document.getElementById('d7LlmKey')||{}).value;if(k)d7LlmKey=k;const c=d7LlmCfg();audit('LLM',`Settings saved: ${c.provider}, model ${c.model||'(none)'}, ${c.enabled?'on':'off'}`);d7Snap(`LLM settings: ${c.provider} ${c.model}`);toast('Saved. The key is kept in memory only.');break}
   case 'd7-llm-test':{const k=(document.getElementById('d7LlmKey')||{}).value;if(k)d7LlmKey=k;if(!d7LlmKey||!d7LlmCfg().model){s.ui.llmTest={ok:false,reason:'Enter the model and the API key first.'};break}s.ui.llmBusy=true;render();const r=await d7LlmCall('/llm/test');s.ui.llmBusy=false;s.ui.llmTest=r&&r.ok?{ok:true,model:r.model,ms:r.ms}:{ok:false,reason:(r&&r.reason)||'No answer.'};audit('LLM',r&&r.ok?'Connection test passed':'Connection test failed');break}
   case 'd7-tfix':{const n=d7Fix(W());const w=W();s.ui.tmsg=n?{t:(s.ui.tmsg||{}).t,ok:true,text:`${n} value${n===1?'':'s'} replaced with valid records from Dynamics 365.`}:{t:(s.ui.tmsg||{}).t,ok:false,text:'No valid replacement records were found.'};if(n&&w)log(w,`Test data: ${n} invalid values replaced`);break}
   case 'd7-spec-del':{const k=(st.hubKnow||[]).find(x=>x.id===v);st.hubKnow=(st.hubKnow||[]).filter(x=>x.id!==v);if(k){audit('Knowledge Hub',`Specification removed: ${k.title}`);d7Snap(`Specification removed: ${k.title}`)}break}
   case 'd7-e2e-new':if(X7)X7.e2eDraft=X7.e2eDraft?null:{name:'',lists:X7.lists.filter(l=>!l.e2e).map(l=>l.id)};break;
   case 'd7-e2e-cancel':if(X7)X7.e2eDraft=null;break;
   case 'd7-e2e-create':{if(!X7||!X7.e2eDraft)break;const D=X7.e2eDraft;const nm=((document.getElementById('d7E2EName')||{}).value||'').trim()||`${XW.process||XW.name} end to end`;
     const order=X7.lists.filter(l=>!l.e2e&&D.lists.includes(l.id));const seen=new Set();const cases=[];order.forEach(l=>l.cases.forEach(c=>{if(!seen.has(c.id)){seen.add(c.id);cases.push({...c})}}));
     const L={id:'X'+xid(),name:nm,folder:null,cases,profile:'Regression',onFailure:'halt',config:xDefaults(),schedule:{mode:'off',at:'09:00'},preflight:{heal:false,impact:true},e2e:order.map(l=>l.id)};X7.lists.push(L);X7.sel=L.id;X7.e2eDraft=null;log(XW,`End-to-end flow “${nm}” created from ${order.length} list${order.length===1?'':'s'} (${cases.length} test cases)`);break}
   case 'd7-e2e-del':{if(!X7)break;const L=X7.lists.find(l=>l.id===v);X7.lists=X7.lists.filter(l=>l.id!==v);if(X7.sel===v)X7.sel=(X7.lists[0]||{}).id||null;if(L)log(XW,`End-to-end flow “${L.name}” deleted`);break}
   default:return}
  save();render()},true);
window.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.d7||typeof st==='undefined'||!st)return;const s=D5S();
  if(t.dataset.d7==='mod'){const d=st.d7draft||(st.d7draft={name:'',mods:[]});const n=document.getElementById('d7PName');if(n)d.name=n.value;d.mods=t.checked?[...new Set([...d.mods,t.value])]:d.mods.filter(x=>x!==t.value);d.mods=D7_MODS.map(m=>m.id).filter(id=>d.mods.includes(id));save();render()}
  else if(t.dataset.d7==='e2el'){const X=st.ws&&st.workspaces[st.ws]&&st.workspaces[st.ws].exec;if(X&&X.e2eDraft){const n=document.getElementById('d7E2EName');if(n)X.e2eDraft.name=n.value;X.e2eDraft.lists=t.checked?[...new Set([...X.e2eDraft.lists,t.value])]:X.e2eDraft.lists.filter(x=>x!==t.value);save();render()}}
  else if(t.dataset.d7==='llm'){const c=d7LlmCfg();c[t.dataset.v]=t.type==='checkbox'?t.checked:t.value.trim();s.ui.llmTest=null;save();if(t.dataset.v==='provider')render()}},true);
window.addEventListener('input',e=>{const t=e.target;if(!t||typeof st==='undefined'||!st)return;if(t.id==='d7PName'){(st.d7draft||(st.d7draft={name:'',mods:[]})).name=t.value;save()}else if(t.id==='d7Aq'){D5S().ui.aq=t.value;const pos=t.selectionStart;render();const n=document.getElementById('d7Aq');if(n){n.focus();n.setSelectionRange(pos,pos)}}},true);
