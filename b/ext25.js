/* ===== ext25: CIO-ready D365 edition =====
   1. The D365 engine is its own area next to the Knowledge Hub. The Knowledge Hub holds what Avo
      knows (standard processes, your organization, your projects); the engine works on your system
      (live configuration, Fit Check, release impact, test data). Both live in st.view 'hub' so every
      existing route, poll and test keeps working; the tab decides the area.
   2. Live configuration: features, workflows and number sequences read from your system decide
      which release changes matter, so fewer items wait for a person.
   3. Test data from the D365 APIs: data sources mapped to test-data columns, every record checked
      before use, and plain requests such as "Add 3 more customers". Records read from D365 stay in
      memory; only the values a test needs are written to its test data. */
IC.db='M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3';
IC.chip='M7 7h10v10H7z M9 3v4 M15 3v4 M9 17v4 M15 17v4 M3 9h4 M3 15h4 M17 9h4 M17 15h4';
const D6_ENG=[['engine','grid','Overview'],['system','cog','Your system'],['fit','target','Fit Check'],['impact','zap','Release impact'],['data','db','Test data']];
const D6_HUB=[['std','layers','Dynamics 365 processes'],['org','user','Your organization'],['records','folder','Projects']];
const d6Ids=a=>a.map(x=>x[0]);
function d6IsEng(){return typeof st!=='undefined'&&!!st&&!edAll()&&st.view==='hub'&&d6Ids(D6_ENG).includes(st.hubTab)}
const d6N=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
const d6When=iso=>{try{return new Date(iso).toLocaleString([], {day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}};
const d6Pl=(n,w)=>`${n} ${w}${n===1?'':'s'}`;

/* ---------- routing: two areas ---------- */
function viewHub(){if(edAll())return viewHubPacks24();const s=D5S();
  const legacy={standard:['std'],rules:['org','rules'],feed:['records','feed'],project:['records','project'],specs:['records','specs']}[st.hubTab];
  if(legacy){st.hubTab=legacy[0];if(legacy[1])s.ui[legacy[0]==='org'?'orgSub':'recSub']=legacy[1]}
  const E=d6Ids(D6_ENG),H=d6Ids(D6_HUB);if(!E.includes(st.hubTab)&&!H.includes(st.hubTab))st.hubTab='std';
  const eng=E.includes(st.hubTab);s.ui[eng?'lastEng':'lastHub']=st.hubTab;return eng?d6EngineArea():d6HubArea()}
const d6Nav=(tabs,cur,extra)=>`<nav class="htabs">${tabs.map(([k,ic,l])=>`<button class="ht ${cur===k?'on':''}" data-act="hub-tab" data-v="${k}">${ico(ic,16)} ${l}${(extra||{})[k]||''}</button>`).join('')}</nav>`;
function d6HubArea(){const s=D5S();const tab=st.hubTab;
  const sub=(key,cur,opts)=>`<nav class="d5subnav">${opts.map(([k,ic,l])=>`<button class="${cur===k?'on':''}" data-act="d5-sub" data-k="${key}" data-v="${k}">${ico(ic,14)} ${l}</button>`).join('')}</nav>`;
  let body;
  if(tab==='org'){const k=s.ui.orgSub||'rules';body=sub('orgSub',k,[['rules','shield',`Business rules <span class="d5tc">${s.rules.filter(r=>r.status==='active').length}</span>`],['know','book','Company knowledge']])+(k==='rules'?d5RulesView():d5BaseBody('org'))}
  else if(tab==='records'){const k=s.ui.recSub||'project';body=sub('recSub',k,[['project','grid','Projects'],['specs','docs','Specs library'],['feed','clock','Change feed']])+(k==='feed'?d5FeedView():d5BaseBody(k))}
  else body=d6Std();
  return `<div class="d6head"><div><h1>Knowledge Hub</h1><p class="d6lede">What Avo knows: Dynamics 365 standard processes, your company’s rules and your projects.</p></div><button class="btn" data-act="nav-engine">${ico('chip',15)} Open the D365 engine</button></div>`+d6Nav(D6_HUB,tab)+`<div class="d5wrap">${body}</div>`}
function d6Badge(){let n=0,tone='go';try{const I=d5Impact();n=I.rows.filter(r=>(r.label==='confirmed'&&!r.accepted)||r.label==='mapped'||r.label==='possible').length;tone=I.verdict[0]}catch(e){}
  return `<span class="d5tb d5tb-${tone}" title="${n?n+' change'+(n===1?'':'s')+' to look at':'Ready'}">${n}</span>`}
function d6EngineArea(){const tab=st.hubTab;
  const body={engine:d6Overview,system:d6System,fit:d6Fit,impact:d6ImpactView,data:d6DataView}[tab]();
  return `<div class="d6head"><div><h1>D365 engine</h1><p class="d6lede">Works on your own Dynamics 365: reads its live configuration, checks fit, weighs every update and finds test data.</p></div></div>${d6ConnBar()}`+d6Nav(D6_ENG,tab,{impact:d6Badge()})+`<div class="d5wrap">${body}</div>`}
function d6ConnBar(){const s=D5S();const p=s.profile;
  if(!p)return `<div class="d6conn"><span class="d6dot"></span><div class="grow"><b>No system connected</b> <span class="faint sm">Connect a sandbox or UAT system, or try the Avo demo sandbox.</span></div>${st.hubTab!=='system'?`<button class="btn sm pri" data-act="hub-tab" data-v="system">Connect</button>`:''}</div>`;
  return `<div class="d6conn on"><span class="d6dot"></span><div class="grow"><b>${esc(p.name)}</b> <span class="faint sm">· ${p.live?'live, through the Avo agent on this PC':'simulated demo system'} · legal entity ${esc(p.le||'all')} · read ${esc(d6When(p.at))}</span></div><button class="btn sm" data-act="d6-refresh">${ico('route',14)} Read again</button><button class="btn sm" data-act="d6-change">Change</button></div>`}

/* ---------- Knowledge Hub: the standard Dynamics 365 processes ---------- */
function d6Std(){const s=D5S();const procs=d5Inscope();const sel=procs.find(p=>p.id===s.ui.proc)||procs[0];const steps=procs.flatMap(p=>p.steps);const tests=steps.flatMap(x=>x.tests);
  return `<section class="panel"><div class="between d6top"><div><h2>Standard Dynamics 365 processes</h2><p class="faint sm">${procs.length} process${procs.length===1?'':'es'} · ${steps.length} steps · ${tests.length} ready-made tests, from Microsoft documentation · engine ${D5_VERSION}</p></div>
     <div class="d5mods">${D5.modules.map(m=>`<label class="d5mod ${s.modules.includes(m.id)?'on':''}"><input type="checkbox" data-d5="mod" value="${m.id}" ${s.modules.includes(m.id)?'checked':''}><b>${esc(m.mono)}</b><span>${esc(m.name)}</span></label>`).join('')}</div></div>
    <div class="d5pgrid">${procs.map(p=>{const pst=p.steps;const pr=pst.filter(x=>['verified','customised'].includes(d5Status(x))).length;const pp=Math.round(pr/pst.length*100);
      return `<button class="d5pcard ${p===sel?'on':''}" data-act="d5-proc" data-v="${p.id}"><div class="between"><span class="d5pc">${p.id}</span><span class="d5risk d5r-${p.risk}">${p.risk==='high'?'High risk':'Medium risk'}</span></div><b>${esc(p.name)}</b><small>${esc(D5.modules.find(m=>m.id===p.module).name)}</small><div class="d5mini"><i style="width:${pp}%"></i></div><small>${pr} of ${pst.length} steps proven · ${pst.reduce((a,x)=>a+x.tests.length,0)} tests</small></button>`}).join('')||'<p class="faint sm">Pick at least one module above.</p>'}</div></section>
   ${sel?d5ProcDetail(sel):''}
   <details class="panel d5how"><summary><b>How Avo decides what’s true</b><span class="faint xs">When sources disagree, the higher one wins and the difference is shown</span></summary>
     <ol class="d5truth"><li><b>Observed</b><span>in your system</span></li><li><b>Approved</b><span>by your business owners</span></li><li><b>Verified</b><span>by a passing run</span></li><li><b>Documented</b><span>by Microsoft</span></li><li><b>Suggested</b><span>never active until approved</span></li></ol>
     <p class="faint xs">Tests run as scripts on stable D365 control names, so the same inputs always give the same result. AI never decides whether a test passes.</p></details>`}

/* ---------- engine: overview for executives ---------- */
function d6PStat(I,p){const procOf=r=>[...new Set(r.tests.map(t=>t.proc))];const rs=I.rows.filter(r=>procOf(r).includes(p.id));const has=k=>rs.some(r=>r.label===k&&!(k==='confirmed'&&r.accepted));
  return has('confirmed')?['conf','Changes confirmed']:has('mapped')?['map','To check']:rs.length?['ok','Ready']:['none','Not touched']}
function d6Overview(){const s=D5S();const p=s.profile;const procs=d5Inscope();const steps=procs.flatMap(x=>x.steps);
  const ver=steps.filter(x=>d5Status(x)==='verified').length;const cust=steps.filter(x=>d5Status(x)==='customised').length;const proven=ver+cust;const pct=steps.length?Math.round(proven/steps.length*100):0;
  const I=d5Impact();const v=I.verdict;const T=d6DataStats();const cfg=p?d6Cfg():null;
  const tile=(tab,ic,n,l,sub,tone)=>`<button class="d5out ${tone||''}" data-act="d5-goto" data-v="${tab}"><span class="d5oic">${ico(ic,18)}</span><b>${n}</b><span class="d5ol">${esc(l)}</span><small>${esc(sub)}</small></button>`;
  const fon=cfg?cfg.features.filter(f=>f.on===true).length:0;
  return `<section class="panel d5exec"><div class="grow"><span class="d5eyebrow">Dynamics 365 engine · ${D5_VERSION}</span><h2>Your Dynamics 365 testing at a glance</h2>
     <p class="faint">Ready-made processes and tests, checked against your own system, your policies and every Microsoft update.</p></div>
    <div class="d5ringwrap"><div class="d5ring" style="--p:${pct}"><div><b>${pct}%</b><span>proven on<br>your system</span></div></div></div></section>
   <div class="d5outs">${tile('system','cog',p?esc(p.le||'All'):'–','Your system',p?`${fon} features on · ${p.live?'live':'demo'}`:'Not connected yet',p?'ok':'')}${tile('fit','target',`${proven}<em>/${steps.length}</em>`,'Steps proven on your system',s.fit?`${s.fit.counts.ok} of ${s.fit.results.length} tests work as-is`:'Run a Fit Check to start',proven?'ok':'')}${tile('impact','zap',esc(v[1]),'Next update',I.upd.name,v[0]==='go'?'ok':v[0]==='nogo'?'bad':'warn')}${tile('data','db',T.rows,'Test data rows from D365',T.tables?`${d6Pl(T.tables,'test')} · ${T.fromApi} added from D365`:'Build tests from the Fit Check first',T.rows?'ok':'')}</div>
   <section class="panel"><div class="between"><h2>By business process</h2><span class="faint xs">Proven on your system · next update · test data</span></div>
    <table class="d5tbl d6ptbl"><tbody>${procs.map(x=>{const pr=x.steps.filter(y=>['verified','customised'].includes(d5Status(y))).length;const pp=Math.round(pr/x.steps.length*100);const [k,l]=d6PStat(I,x);const dr=T.byProc[x.id]||0;
      return `<tr><td><b>${esc(x.name)}</b></td><td class="d6bar"><div class="d5mini"><i style="width:${pp}%"></i></div><span class="faint xs">${pr}/${x.steps.length} steps</span></td><td><span class="d6st d6st-${k}">${l}</span></td><td class="faint sm">${dr?d6Pl(dr,'data row'):'–'}</td></tr>`}).join('')}</tbody></table></section>`}

/* ---------- engine: your system (connection + live configuration) ---------- */
function d6Connect(){const s=D5S();const c=s.ui.conn;const live=c.mode==='live';const err=s.ui.connErr;
  if(bridgeOK===null&&typeof checkBridge==='function')checkBridge().then(()=>{if(st.hubTab==='system')render()});
  const fld=(k,l,ph,type)=>`<label><span>${l}</span><input class="field" data-d5="conn" data-v="${k}" ${type?`type="${type}"`:''} placeholder="${esc(ph||'')}" value="${esc(c[k]||'')}"></label>`;
  const typ=`<label><span>Environment type</span><select class="field" data-d5="conn" data-v="type">${[['sandbox','Sandbox'],['uat','UAT'],['production','Production']].map(([v,l])=>`<option value="${v}" ${c.type===v?'selected':''}>${l}</option>`).join('')}</select></label>`;
  return `<section class="panel"><h2>Connect your Dynamics 365</h2><p class="faint sm">Avo reads the configuration and master data of a sandbox or UAT system. Production is refused: tests create and post documents.</p>
   <div class="d5seg"><button class="${!live?'on':''}" data-act="d5l-mode" data-v="demo">Avo demo sandbox</button><button class="${live?'on':''}" data-act="d5l-mode" data-v="live">Your D365 sandbox</button></div>
   ${live?`<div class="d5form">${fld('name','Environment name','Contoso UAT')}${fld('url','Environment URL','https://yourorg-uat.sandbox.operations.dynamics.com')}${typ}${fld('le','Legal entity','USMF')}</div>
     <div class="sidelabel d5sub">Read your system (Microsoft Entra app registration)</div>
     <div class="d5form">${fld('tenant','Tenant ID','00000000-0000-0000-0000-000000000000')}${fld('clientId','Client ID','Application (client) ID')}<label><span>Client secret</span><input class="field" id="d5Secret" type="password" placeholder="${d5Secret?'Entered · kept in memory only':'Kept in memory only, never saved'}"></label></div>
     <div class="sidelabel d5sub">Run tests (test user)</div>
     <div class="d5form">${fld('user','Test user','avo.test@yourorg.com')}<label><span>Password (optional)</span><input class="field" id="d5Pw" type="password" placeholder="${d5Pw?'Entered · kept in memory only':'Leave empty if you sign in below'}"></label></div>
     <div class="d5signin"><div class="grow"><b>Sign in once in the browser</b><p class="faint sm">Opens the sandbox in a browser on this PC. Sign in as the test user, including any multi-factor prompt, then press Done. Test runs reuse that sign-in.</p></div>
      ${s.ui.signing?`<button class="btn pri" data-act="d5l-signed">${ico('check',15)} Done, I’m signed in</button>`:`<button class="btn" data-act="d5l-signin">${ico('lock',15)} ${c.signedIn?'Sign in again':'Open the sign-in'}</button>`}${c.signedIn?`<span class="d5ok">${ico('check',13)} Signed in</span>`:''}</div>
     <div class="d5bridge ${d5Bridge()?'ok':''}">${ico(d5Bridge()?'check':'alert',14)} ${d5Bridge()?'The Avo live recorder is running on this PC.':'Start the Avo live recorder on this PC (Start Live Recorder.bat). It reaches your sandbox from inside your network.'}</div>
     <details class="d5det2 d5setup"><summary><b>First time: set up the app registration</b><span class="faint xs">about 10 minutes, once</span></summary><ol class="sm">
      <li>In the Azure portal, open <b>Microsoft Entra ID › App registrations › New registration</b>. Name it “Avo Assure”. Copy the <b>Application (client) ID</b> and <b>Directory (tenant) ID</b>.</li>
      <li>Under <b>Certificates & secrets</b>, create a client secret and copy its <b>value</b>.</li>
      <li>In Dynamics 365, open <b>System administration › Setup › Microsoft Entra ID applications</b>, add the client ID and map it to a user with read access to customers, vendors, products, warehouses, sales orders, feature management, workflows and number sequences.</li>
      <li>Create a dedicated test user with the roles your processes need, in the legal entity you test.</li></ol></details>`
    :`<div class="d5form">${fld('name','Environment name')}${fld('url','URL')}${typ}${fld('le','Legal entity')}</div>
     <div class="d5note">${ico('shield',14)} <span>The Avo demo sandbox is a simulated D365 system with known customisations, for trying the engine without a sandbox.</span></div>`}
   ${err?`<div class="d5warn">${ico('alert',14)} ${esc(err)}</div>`:''}
   <div class="row end">${s.profile?`<button class="btn" data-act="d6-cancel">Cancel</button>`:''}<button class="btn pri" data-act="${live?'d5l-discover':'d5-fit-connect'}" ${s.ui.busy?'disabled':''}>${ico('arrow',15)} ${s.ui.busy?'Reading your system…':'Read the system'}</button></div></section>`}
/* features: read from the system, or set by a person when the system can't tell */
function d6Has(list,n){return (list||[]).some(x=>d6N(x)===d6N(n))}
function d6FeatState(n){const s=D5S();const p=s.profile;const set=(s.cfgSet||{})[d6N(n)];if(set)return {on:set.on,src:`Confirmed by ${set.by}`,manual:true};
  if(!p)return {on:null,src:'No system connected'};
  const from=p.live?'Read from your system':'Demo system';
  if(d6Has(p.featuresOn,n))return {on:true,src:from};if(d6Has(p.featuresOff,n))return {on:false,src:from};
  if(p.featuresKnown!==false)return {on:false,src:p.live?'Not switched on in your system':'Not switched on (demo system)'};
  return {on:null,src:'Not readable from your system'}}
function d6Cfg(){const s=D5S();const p=s.profile||{};let I=null;try{I=d5Impact()}catch(e){}
  const names=new Map();[...(p.featuresOn||[]),...(p.featuresOff||[])].forEach(n=>names.set(d6N(n),n));Object.values(s.cfgSet||{}).forEach(x=>names.set(d6N(x.name),x.name));(I?I.rows:[]).forEach(r=>{if(r.feat&&!names.has(d6N(r.feat)))names.set(d6N(r.feat),r.feat)});
  const features=[...names.values()].sort((a,b)=>a.localeCompare(b)).map(n=>{const f=d6FeatState(n);return {name:n,...f,matters:I?I.rows.filter(r=>r.feat&&d6N(r.feat)===d6N(n)).map(r=>r.it.title):[]}});
  return {features}}
function d6System(){const s=D5S();const p=s.profile;if(!p||(s.ui.sysEdit&&p.at===s.ui.sysEditAt))return d6Connect();
  const cfg=d6Cfg();const ns=p.numberSequences;const wf=p.workflows&&p.workflows.poApproval;const wl=p.wfList||[];const read=p.read||[];
  const fpill=f=>f.on===true?'<span class="d6st d6st-ok">On</span>':f.on===false?'<span class="d6st d6st-none">Off</span>':'<span class="d6st d6st-map">Unknown</span>';
  return `<div class="d5kpis">${d5Kpi(p.legalEntities.length,'Legal entities',p.legalEntities.slice(0,4).join(', '))}${d5Kpi(cfg.features.filter(f=>f.on===true).length,'Features switched on',p.featuresKnown===false?'feature list not readable':'')}${d5Kpi(wf?1:wl.length,'Approval workflows',wf?`purchase orders from ${d5Fmt(wf.threshold,wf.currency)}`:wl.length?'read from your system':'not readable')}${d5Kpi(ns?ns.missing.length:'–','Number sequence gaps',ns?`${ns.ok} set up`:'not readable')}${d5Kpi((s.fit?s.fit.customisations:p.customisations||[]).length,'Forms differ from standard',s.fit?'found by the Fit Check':'Fit Check finds these')}</div>
   <section class="panel"><div class="between"><h2>Features that decide release impact</h2><span class="faint xs">Each update change that depends on a feature is decided by this list</span></div>
    ${cfg.features.length?cfg.features.map(f=>`<div class="d6feat"><div class="grow"><b>${esc(f.name)}</b><div class="faint xs">${esc(f.src)}${f.matters.length?` · matters for: ${esc(f.matters.join('; '))}`:''}</div></div>${fpill(f)}
      ${f.on===null||f.manual?`<span class="d6pair"><button class="btn sm ${f.on===true?'pri':''}" data-act="d6-feat" data-v="${esc(f.name)}" data-on="1">It’s on</button><button class="btn sm ${f.on===false?'pri':''}" data-act="d6-feat" data-v="${esc(f.name)}" data-on="0">It’s off</button></span>`:''}</div>`).join(''):'<p class="faint sm">No feature-dependent changes in the selected update.</p>'}</section>
   <section class="panel"><h2>Workflows and setup</h2>
    ${wf?`<div class="d5li">${ico('check',13)} Purchase order approval starts at <b>${esc(d5Fmt(wf.threshold,wf.currency))}</b>, approvers: ${esc(wf.approvers.join(', '))}</div>`:''}
    ${wl.map(x=>`<div class="d5li">${ico(x.active?'check':'x',13)} ${esc(x.name)}${x.type?` <span class="faint xs">${esc(x.type)}</span>`:''}${x.active?'':' <span class="faint xs">· not active</span>'}</div>`).join('')}
    ${ns?(ns.missing.length?ns.missing.map(m=>`<div class="d5li">${ico('alert',13)} Number sequence not set up: ${esc(m)}</div>`).join(''):`<div class="d5li">${ico('check',13)} Every number sequence Avo checked is set up</div>`):''}
    ${!wf&&!wl.length&&!ns?'<p class="faint sm">Workflows and number sequences weren’t readable. The Fit Check run finds setup gaps instead.</p>':''}</section>
   ${read.length?`<details class="panel d5det2"><summary><b>What Avo read</b><span class="faint xs">${read.filter(r=>r.status==='read').length} of ${read.length} data entities answered · ${esc(d6When(p.at))}</span></summary><table class="d5tbl"><thead><tr><th>What</th><th>Data entity</th><th>Result</th></tr></thead><tbody>${read.map(r=>`<tr><td>${esc(D6_READN[r.key]||r.key)}</td><td><code>${esc(r.entity)}</code></td><td>${r.status==='read'?d6Pl(r.count,'record'):esc(r.status)}</td></tr>`).join('')}</tbody></table></details>`:''}`}
const D6_READN={legalEntities:'Legal entities',customers:'Customers',vendors:'Vendors',items:'Released products',warehouses:'Warehouses',onhand:'Stock on hand',features:'Feature management',workflows:'Workflows',numberSequences:'Number sequences'};

/* live discovery, now with configuration */
async function d6LiveDiscover(){const s=D5S();const c=s.ui.conn;
  if(c.type==='production'){s.ui.connErr='Production is refused: the Fit Check creates and posts documents. Use a sandbox or UAT system.';return}
  if(!/^https?:\/\/.+/i.test(c.url||'')){s.ui.connErr='Enter the environment URL, starting with https://';return}if(!c.tenant||!c.clientId||!d5Secret){s.ui.connErr='Enter the tenant ID, client ID and client secret.';return}
  if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge()){s.ui.connErr='Start the Avo live recorder on this PC first (Start Live Recorder.bat).';return}
  s.ui.busy=true;s.ui.connErr='';render();const r=await bridge('/d365/discover',{url:c.url,le:c.le,tenant:c.tenant,clientId:c.clientId,secret:d5Secret},90000).catch(x=>({ok:false,reason:x.message}));s.ui.busy=false;
  if(!r||!r.ok){s.ui.connErr=(r&&r.reason)||'The live recorder didn’t answer.';return}const d=r.data;const st0=d.stock||{};const items=[...d.items].sort((x,y)=>(Object.values(st0[y]||{}).some(q=>q>0)?1:0)-(Object.values(st0[x]||{}).some(q=>q>0)?1:0));
  const it0=items[0];const whs=st0[it0]?Object.keys(st0[it0]).sort().filter(k=>st0[it0][k]>0):[];const C=d.config||{};const F=C.features||{};const N=C.numberSequences||{};
  s.profile={id:'live',live:true,name:c.name||'Your D365 sandbox',url:c.url,le:c.le,version:'Not readable through OData',legalEntities:d.legalEntities,featuresOn:F.on||[],featuresOff:F.off||[],featuresKnown:!!F.read,numberSequences:N.read?{ok:N.ok||0,missing:N.missing||[]}:null,customisations:[],workflows:null,wfList:(C.workflows||{}).list||[],read:r.read,at:r.at,answers:{},
    master:{customers:d.customers,items,vendors:d.vendors,warehouses:d.warehouses,defaultWarehouse:whs[0]||d.warehouses[0]||'',site:'',stock:st0,salesChannels:[],accounts:[],dimensions:[],ceAccount:''}};
  d5Inscope().forEach(p=>p.steps.forEach(x=>{if((s.know[x.id]||'documented')==='documented')s.know[x.id]='observed'}));s.ui.fitStep='discover';s.ui.sysEdit=false;d6Pool={};
  d5Feed('Discovery',`Read ${s.profile.name}: ${d.legalEntities.length} legal entities, ${d.customers.length} customers, ${d.items.length} products, ${d.vendors.length} vendors${F.read?`, ${(F.on||[]).length} features on`:''}`,c.url)}
function d6DemoConnect(){const s=D5S();const c=s.ui.conn;s.profile=JSON.parse(JSON.stringify(D5_DEMO));s.profile.name=c.name||D5_DEMO.name;s.profile.le=c.le;s.profile.at=new Date().toISOString();s.ui.fitStep=s.fit?s.ui.fitStep:'discover';
  d5Feed('Discovery',`System profile read again from ${s.profile.name}`,s.profile.name)}

/* ---------- engine: Fit Check (connection lives in Your system) ---------- */
function d6Fit(){const s=D5S();const p=s.profile;
  if(s.ui.fitStep==='run'&&(s.ui.running||s.ui.lrun))return d5FitRunView();
  if(!p)return `<section class="panel d6empty">${ico('target',26)}<div class="grow"><h2>Connect your system first</h2><p class="faint sm">The Fit Check runs the standard library on your sandbox and shows what works as-is and what differs.</p></div><button class="btn pri" data-act="hub-tab" data-v="system">Connect your system</button></section>`;
  if(s.ui.fitStep==='report'&&s.fit)return d5FitReport();
  return d6FitStart()}
function d6FitStart(){const s=D5S();const p=s.profile;const procs=d5Inscope();const sel=s.ui.fprocs||procs.map(x=>x.id);const all=d5Tests().filter(t=>s.modules.includes(d5Proc(t.proc).module));const n=p.live?all.filter(t=>sel.includes(t.proc)).length:all.length;
  return `<section class="panel"><div class="between"><div><h2>Fit Check on ${esc(p.name)}</h2><p class="faint sm">Runs Avo’s ready-made Dynamics 365 tests on your system and shows what works as-is, what needs data or setup, and what you have customised.</p></div>${s.fit?`<button class="btn sm" data-act="d6-fit-report">See the last result · ${Math.round(s.fit.counts.ok/s.fit.results.length*100)}% as-is</button>`:''}</div>
   ${p.live?`<div class="sidelabel d5sub">Processes to check</div><div class="d5pchk">${procs.map(x=>`<label class="d5bp"><input type="checkbox" data-d5="fproc" value="${x.id}" ${sel.includes(x.id)?'checked':''}> ${esc(x.name)} <span class="faint xs">${x.steps.reduce((a,y)=>a+y.tests.length,0)} tests</span></label>`).join('')}</div>`:`<p class="sm">${procs.map(x=>esc(x.name)).join(' · ')}</p>`}
   ${s.ui.connErr?`<div class="d5warn">${ico('alert',14)} ${esc(s.ui.connErr)}</div>`:''}
   <div class="row end"><button class="btn pri" data-act="${p.live?'d5l-run':'d5-fit-run'}" ${n?'':'disabled'}>${ico('target',15)} ${p.live?`Run ${d6Pl(n,'test')} on your sandbox`:`Run the standard library (${n} tests)`}</button></div></section>`}

/* ---------- release impact, decided by live configuration ---------- */
const D6_CFG_MAP=[[/vendor invoice automation/i,'Vendor invoice automation'],[/global inventory accounting/i,'Global inventory accounting'],[/customer credit|credit (and collections|management)|credit limit/i,'Credit management'],[/purchase order change management|change management for purchase/i,'Purchase order change management']];
function d6FeatureOf(it){if(it.feature)return it.feature;const t=`${it.title} ${it.change||''}`;const m=D6_CFG_MAP.find(x=>x[0].test(t));return m?m[1]:''}
function d5Impact(){const s=D5S();const upd=d5Updates().find(u=>u.id===s.impact.upd)||D5_UPDATES[0];const P0=d5Profile();const prof=P0||{featuresOn:[],name:'Standard profile (no system connected)'};const inScope=d5Inscope();const tests=inScope.flatMap(p=>p.steps.flatMap(st=>st.tests));
  const run=s.impact.run&&s.impact.run.upd===upd.id?s.impact.run:null;const sys=P0?P0.name:'';const wf=P0&&P0.workflows&&P0.workflows.poApproval;
  const rows=upd.items.map(it=>{let label,reason='',hit=[];const ev=[];const feat=d6FeatureOf(it);const fs=feat?d6FeatState(feat):null;
    if(fs&&fs.on!==null)ev.push(`${feat} is ${fs.on?'on':'off'}${fs.manual?` (${fs.src.toLowerCase()})`:sys?` in ${sys}`:''}`);
    if(wf&&/workflow|approv/i.test(it.title))ev.push(`Your purchase order approval workflow starts at ${d5Fmt(wf.threshold,wf.currency)}`);
    if(!s.modules.includes(it.module)){label='none';reason='Module not in your scope'}
    else if(feat&&fs.on===false){label='none';reason=`Feature “${feat}” is off in your system`}
    else if(feat&&fs.on===null&&!(it.forms.length&&!it.feature)){label='possible';reason=`Feature “${feat}”: not known yet whether you use it`}
    else if(it.forms.length&&(hit=tests.filter(t=>it.forms.includes(t.form))).length){label='mapped';reason=`Touches ${it.forms.join(', ')}`}
    else if((it.keywords||[]).length||feat){const steps=inScope.flatMap(p=>p.steps);const k=(it.keywords||[]).find(k=>steps.some(st=>(st.n+' '+st.fields.join(' ')).toLowerCase().includes(k)));if(k||feat){label='possible';reason=feat?`Feature “${feat}” is on, so this applies to you; no reviewed mapping to your tests yet`:`Keyword “${k}” matches your process steps; no reviewed mapping yet`}else{label='none';reason='Touches nothing in your scope'}}
    else{label='none';reason='Touches nothing in your scope'}
    if(label==='possible'&&s.impact.reviewed[upd.id+':'+it.id]){label='none';reason='Reviewed: '+s.impact.reviewed[upd.id+':'+it.id]}
    if(label==='mapped'&&run){const r=run.items[it.id];if(r){label=r.changed?'confirmed':'checked';reason=r.changed?(it.change||r.why||'Affected tests failed on the updated sandbox'):'Affected tests passed on the updated sandbox'}}
    return {it,label,reason,tests:hit,feat,fstate:fs?fs.on:undefined,ev,accepted:!!s.impact.accepted[upd.id+':'+it.id]}});
  const n=k=>rows.filter(r=>r.label===k).length;const open=rows.filter(r=>r.label==='confirmed'&&!r.accepted);
  const verdict=open.some(r=>r.tests.some(t=>d5Step(t.step).risk==='high'))?['nogo','Not ready','Confirmed changes on high-risk steps are not resolved yet.']:(n('mapped')||n('possible')||open.length)?['review','Ready after review',`${n('mapped')} mapped item${n('mapped')===1?'':'s'} to run and ${n('possible')} to review.`]:['go','Ready','Every affected test was run on the updated sandbox and all changes are accepted.'];
  const feats=rows.filter(r=>r.feat).map(r=>r.feat+':'+r.fstate).sort();
  return {upd,rows,n,verdict,profile:prof,fp:d5Hash({engine:D5_VERSION,upd:upd.id,modules:[...s.modules].sort(),features:[...(prof.featuresOn||[])].sort(),cfg:feats,run:run?run.items:null})}}
function d6ImpactView(){const s=D5S();const I=d5Impact();const v=I.verdict;const tech=!!s.ui.itech;const procs=d5Inscope();const ups=d5Updates();const o=s.ui.notesOpen;const busy=s.ui.nbusy;
  const procOf=r=>[...new Set(r.tests.map(t=>t.proc))];const order=['confirmed','possible','mapped','checked','none'];const run=I.n('mapped');
  const row=r=>{const L=D5_PLAIN[r.label];const pn=procOf(r).map(id=>d5Proc(id).name);
     const what=r.label==='confirmed'?r.reason:r.label==='checked'?'Your tests passed on the updated sandbox, so nothing changes for your users.':r.label==='mapped'?`Touches ${pn.join(', ')}. Run your tests on the updated sandbox to see whether anything changes.`:r.label==='possible'?(r.feat&&r.fstate==null?`Depends on “${r.feat}”, which Avo can’t read from your system. Tell Avo whether it’s on.`:r.feat?`“${r.feat}” is on in your system, so this applies to you. Confirm whether it changes your processes.`:'Could touch your processes; no reviewed mapping yet. Confirm whether it applies.'):r.reason;
     return `<div class="d5ich ${r.label==='none'?'d5dim':''}"><span class="d5ilab ${r.label==='confirmed'&&r.accepted?'d5i-ok':L[1]}">${r.label==='confirmed'&&r.accepted?'Accepted':L[0]}</span><div class="grow"><b>${esc(r.it.title)}</b><p>${esc(what)}</p>
      ${r.ev.length?`<div class="d6ev">${ico('cog',13)} ${esc(r.ev.join(' · '))}</div>`:''}${pn.length&&r.label!=='mapped'?`<div class="d5pchips">${pn.map(n=>`<span>${esc(n)}</span>`).join('')}</div>`:''}
      ${tech?`<div class="d5meta"><span>${esc(r.it.type)} · ${esc(D5.modules.find(m=>m.id===r.it.module).mono)}</span><span>${esc(r.reason)}</span></div>${r.tests.length?`<div class="d5tests">${r.tests.map(t=>`<span class="d5t">${esc(t.id)} · ${esc(t.name)}</span>`).join('')}</div>`:''}`:''}</div>
      ${r.label==='confirmed'?(r.accepted?`<span class="d5ok">${ico('check',13)} Tests updated</span>`:`<button class="btn sm pri" data-act="d5-imp-accept" data-v="${r.it.id}">Accept and update tests</button>`):r.label==='possible'?(r.feat&&r.fstate==null?`<span class="d6pair"><button class="btn sm" data-act="d6-feat" data-v="${esc(r.feat)}" data-on="1">It’s on</button><button class="btn sm" data-act="d6-feat" data-v="${esc(r.feat)}" data-on="0">It’s off</button></span>`:`<button class="btn sm" data-act="d5-imp-review" data-v="${r.it.id}">Doesn’t apply to us</button>`):''}</div>`};
  const act=I.rows.filter(r=>r.label!=='none').sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label));const none=I.rows.filter(r=>r.label==='none');const byCfg=none.filter(r=>r.feat&&r.fstate===false).length;
  return `<section class="panel d5verdict d5v-${v[0]}"><div class="d5vicon">${ico(v[0]==='go'?'check':v[0]==='nogo'?'alert':'clock',26)}</div><div class="grow"><div class="d6updrow"><select class="field" data-d5="upd" aria-label="Update">${ups.map(u=>`<option value="${u.id}" ${u.id===(s.impact.upd||'sample-a')?'selected':''}>${esc(u.name)}${u.live?'':' (sample)'}</option>`).join('')}</select><button class="d5link" data-act="d5l-notes-open">${ico('import',13)} Load release notes</button></div>
     <h2>${esc(v[1])}</h2><p>${esc(v[0]==='go'?'Every change that touches your processes has been tested and accepted.':v[0]==='nogo'?'Some changes affect high-risk steps in your processes. Review and accept them before the update reaches production.':`${run?`${run} change${run===1?'':'s'} to check by running your tests`:''}${run&&I.n('possible')?' and ':''}${I.n('possible')?`${I.n('possible')} to review`:''}.`)}${byCfg?` ${byCfg} ruled out by your live configuration.`:''}</p></div>
    ${run?`<button class="btn pri" data-act="${I.upd.live?'d5l-imprun':'d5-imp-run'}" ${D5S().ui.lrun?'disabled':''}>${ico('target',15)} Check on the updated sandbox</button>`:''}</section>
   ${o?`<section class="panel"><h2>Load release notes</h2><div class="d5two"><div><div class="sidelabel">From Microsoft Learn</div><p class="faint xs">Paste the address of the “What’s new or changed” page for the version. The live recorder on this PC downloads it.</p><input class="field" id="d5NotesUrl" placeholder="https://learn.microsoft.com/…" value="${esc(s.ui.notesUrl||'')}"><div class="row end"><button class="btn pri" data-act="d5l-notes-fetch" ${busy?'disabled':''}>${busy?'Fetching…':'Fetch'}</button></div></div>
     <div><div class="sidelabel">Paste</div><p class="faint xs">One change per line, or rows copied from a table (module, feature, description).</p><input class="field" id="d5NotesName" placeholder="Name, e.g. Service update 10.0.x" value="${esc(s.ui.notesName||'')}"><textarea class="field d5ta" id="d5NotesText" placeholder="Sales order header: …"></textarea><div class="row end"><button class="btn pri" data-act="d5l-notes-paste">Read pasted notes</button></div></div></div>
     ${s.ui.notesErr?`<div class="d5warn">${ico('alert',14)} ${esc(s.ui.notesErr)}</div>`:''}</section>`:''}
   <div class="d6procrow">${procs.map(p=>{const [k,l]=d6PStat(I,p);return `<div class="d6pc d6pc-${k}"><span class="d5ipdot"></span><b>${esc(p.name)}</b><span>${l}</span></div>`}).join('')}</div>
   <section class="panel"><div class="between"><h2>Changes that matter to you</h2><span class="faint xs">${act.length} of ${I.rows.length} in this update</span></div>
    ${act.length?act.map(row).join(''):`<p class="faint sm">Nothing in this update touches your processes.</p>`}
    ${none.length?`<details class="d6none"><summary>${d6Pl(none.length,'change')} ${none.length===1?'doesn’t':'don’t'} affect you${byCfg?` · ${byCfg} ruled out by your configuration`:''}</summary>${none.map(row).join('')}</details>`:''}</section>
   <details class="panel d5how"><summary><b>About this analysis</b><span class="faint xs">System: ${esc(I.profile.name)} · fingerprint <code>${esc(I.fp)}</code></span></summary>
    <p class="faint sm">${esc(I.upd.note)}</p>${!d5Profile()?`<p class="sm">No system connected, so feature-based changes can’t be ruled out. <button class="d5link" data-act="d5-goto" data-v="system">Connect your system</button></p>`:''}
    <label class="d5tech"><input type="checkbox" data-d5="itech" ${tech?'checked':''}> Show technical details</label>
    <div class="d5rules">${order.map(k=>`<div><b>${D5_PLAIN[k][0]}</b> ${esc(D5_PLAIN[k][2])}.</div>`).join('')}</div></details>`}

/* ---------- test data from the D365 APIs ---------- */
/* each business object: the data entity it comes from, the test-data columns it fills, the checks a record must pass */
const D6_SRC={
 cust:{n:'Customers',one:'customer',entity:'CustomersV3',key:'Customer account',map:{'Customer account':'id','Customer group':'group','Currency':'currency'},checks:['Belongs to your legal entity','Not on hold','Has a customer group','Has a currency']},
 vend:{n:'Vendors',one:'vendor',entity:'VendorsV2',key:'Vendor account',map:{'Vendor account':'id','Vendor group':'group','Currency':'currency'},checks:['Belongs to your legal entity','Not on hold','Has a vendor group','Has a currency']},
 item:{n:'Products',one:'product',entity:'ReleasedProductsV2 + InventWarehouseOnHandV2',key:'Item number',map:{'Item number':'id','Warehouse':'warehouse','Site':'site'},checks:['Released in your legal entity','Has stock in a warehouse']},
 so:{n:'Sales orders',one:'sales order',entity:'SalesOrderHeadersV2',key:'Sales order',map:{'Sales order':'id','Customer account':'customer'},checks:['Open: not invoiced or cancelled','Its customer can be used']}};
/* simulated records for the demo sandbox (invented names) */
const D6_DEMO_DATA={
 cust:[['US-001','Harbor Retail San Diego','10','USD'],['US-002','Harbor Retail Los Angeles','10','USD'],['US-003','Pine Wholesale','20','USD'],['US-004','Granite Wholesale','20','USD'],['US-005','Lakeside Europe','30','EUR'],['US-006','Sunrise Distribution','20','USD'],['US-007','Meadow Health','30','USD','All'],['US-008','Owl Supplies','','USD'],['US-009','Summit Insurance','30','USD'],['US-099','Credit hold test customer','10','USD','Invoice'],['DE-001','Rhein Handel','10','EUR','','DEMF']].map(([id,name,group,currency,hold,le])=>({id,name,group,currency,hold:hold||'',le:le||'USMF',creditHold:id==='US-099'})),
 vend:[['US-101','Fabrikam Parts','10','USD'],['US-102','Northern Metals','10','USD'],['US-103','Coastal Packaging','20','USD'],['US-104','Delta Freight','20','USD','All'],['US-105','Orbit Electronics','30','']].map(([id,name,group,currency,hold])=>({id,name,group,currency,hold:hold||'',le:'USMF'})),
 item:[['1000','Surface tablet','11','1'],['1001','Desk lamp','11','1'],['1002','Office chair',''],['1003','Speaker set','13','1'],['D0001','Mid-range speaker','24','2']].map(([id,name,warehouse,site])=>({id,name,warehouse:warehouse||'',site:site||'',le:'USMF'})),
 so:[['SO-000101','US-001','Backorder'],['SO-000102','US-002','Invoiced'],['SO-000103','US-003','Backorder'],['SO-000104','US-004','Canceled'],['SO-000105','US-007','Backorder'],['SO-000106','US-006','Backorder']].map(([id,customer,status])=>({id,customer,status,le:'USMF'}))};
let d6Pool={};
function d6Bad(kind,r,le,pools){const b=[];if(le&&r.le&&d6N(r.le)!==d6N(le))b.push(`In legal entity ${r.le}`);
  if(kind==='cust'||kind==='vend'){if(r.hold)b.push(`On hold (${r.hold})`);if(!r.group)b.push(`No ${kind==='cust'?'customer':'vendor'} group`);if(!r.currency)b.push('No currency')}
  if(kind==='item'&&!r.warehouse)b.push('No stock in any warehouse');
  if(kind==='so'){if(/invoic|cancel/i.test(r.status||''))b.push(`Status ${r.status}`);const cp=(pools||{}).cust;const c=cp&&cp.rows.find(x=>x.id===r.customer);if(c&&d6Bad('cust',c,le).length)b.push(`Customer ${r.customer} can’t be used`)}
  return b}
async function d6LoadPools(kinds,force){const s=D5S();const p=s.profile;if(!p)throw new Error('Connect your system first.');
  for(const k of kinds){if(d6Pool[k]&&!force&&d6Pool[k].sys===p.at)continue;
    if(!p.live){d6Pool[k]={sys:p.at,live:false,rows:D6_DEMO_DATA[k].map(x=>({...x})),entity:D6_SRC[k].entity,at:new Date().toISOString()};continue}
    if(!d5Secret)throw new Error('Enter the client secret again in Your system: it is kept in memory only.');
    if(typeof checkBridge==='function')await checkBridge(true);if(!d5Bridge())throw new Error('Start the Avo live recorder on this PC first (Start Live Recorder.bat).');
    const c=s.ui.conn;const r=await bridge('/d365/data',{url:c.url,le:c.le,tenant:c.tenant,clientId:c.clientId,secret:d5Secret,object:k},90000).catch(x=>({ok:false,reason:x.message}));
    if(!r||!r.ok)throw new Error((r&&r.reason)||'The live recorder didn’t answer.');
    d6Pool[k]={sys:p.at,live:true,rows:r.rows,entity:r.entity,at:r.at}}}
function d6Ws(){const s=D5S();const id=s.ui.dws||(s.imported&&s.imported.ws);let w=id&&st.workspaces[id];if(!w||!d6Tables(w).length)w=Object.values(st.workspaces).find(x=>d6Tables(x).length);return w||null}
function d6Tables(w){const A=w&&w.author;if(!A||!A.cases)return [];return A.cases.filter(c=>c.d5Key&&c.table).map(c=>({c,t:(A.tables||[]).find(t=>t.id===c.table)})).filter(x=>x.t)}
function d6Kinds(t){return Object.keys(D6_SRC).filter(k=>t.cols.some(c=>c.name===D6_SRC[k].key))}
function d6DataStats(){const w=d6Ws();const T=w?d6Tables(w):[];const byProc={};let rows=0,fromApi=0;T.forEach(({c,t})=>{rows+=t.rows.length;fromApi+=t.rows.filter(r=>r.d6).length;const p=c.d5Key.split('-')[0];byProc[p]=(byProc[p]||0)+t.rows.length});return {tables:T.length,rows,fromApi,byProc}}
const D6_NUM={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
function d6Parse(text){const t=' '+String(text||'').toLowerCase().replace(/[^a-z0-9\- ]+/g,' ').replace(/\s+/g,' ')+' ';if(t.trim().length<3)return null;
  if(/\b(check|validate|verify|refresh)\b/.test(t)&&!/\b(add|more|give|get|need)\b/.test(t))return {verb:'check'};
  const tm=t.match(/ (?:to|for) ((?:the )?(?:test )?[a-z0-9][a-z0-9 -]{2,}) $/);const target0=tm&&!/^(group|usd|eur|gbp|stock|credit|legal)/.test(tm[1])?tm[1]:'';const head=target0?t.slice(0,tm.index)+' ':t;
  const kind=/sales orders?/.test(head)?'so':/\b(customers?)\b/.test(head)?'cust':/\b(vendors?|suppliers?)\b/.test(head)?'vend':/\b(products?|items?)\b/.test(head)?'item':null;if(!kind)return null;
  const d=t.match(/\b(\d{1,2})\b/);const w=Object.keys(D6_NUM).find(k=>new RegExp(` ${k} `).test(t));let n=d?parseInt(d[1],10):w?D6_NUM[w]:1;n=Math.max(1,Math.min(20,n));
  const grp=(t.match(/\bgroup ([a-z0-9-]+)/)||[])[1]||'';const cur=(t.match(/\b(usd|eur|gbp|inr|cad|dkk|jpy|aud)\b/)||[])[1]||'';
  const neg=/credit hold|on hold|blocked/.test(t);const all=/\b(all|every) (tests?|test cases?|tables?)\b/.test(t);const replace=/\b(replace|instead|swap)\b/.test(t);
  return {verb:replace?'replace':'add',kind,n,grp:grp.toUpperCase(),cur:cur.toUpperCase(),neg,all,target:all?'':target0.replace(/^(the )?(test )?/,'').trim()}}
function d6Targets(w,q){const s=D5S();const key=D6_SRC[q.kind].key;let T=d6Tables(w).filter(x=>x.t.cols.some(c=>c.name===key));if(!T.length)return T;
  if(q.all)return T;if(q.target&&!/^(all|every)/.test(q.target)){const m=T.filter(x=>{const nm=(x.c.name+' '+x.c.d5Key).toLowerCase();return nm.includes(q.target)||q.target.split(' ').filter(w=>w.length>3).every(w=>nm.includes(w))});if(m.length)return m}
  const cur=T.find(x=>x.t.id===s.ui.dtab);return [cur||T[0]]}
async function d6Ask(text){const s=D5S();const q=d6Parse(text);
  if(!q)return {err:'Avo can add customers, vendors, products or sales orders, or check your test data. Try “Add 3 more customers” or “Check my test data”.'};
  if(!s.profile)return {err:'Connect your system first, so Avo can read records from it.'};const w=d6Ws();if(!w)return {err:'Build your test cases from the Fit Check first, then ask for test data.'};
  if(q.verb==='check')return d6CheckAll(w);
  const src=D6_SRC[q.kind];const T=d6Targets(w,q);if(!T.length)return {err:q.kind==='so'?'Your tests create their own sales orders, so none of your test data needs an existing one.':`None of your test data uses ${src.key}.`};
  await d6LoadPools(q.kind==='so'?['so','cust']:[q.kind]);const le=s.profile.le;const pool=d6Pool[q.kind].rows.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const skipped=[];const usable=pool.filter(r=>{const bad=d6Bad(q.kind,r,le,d6Pool);if(q.neg){if(!r.hold&&!r.creditHold){return false}return !bad.filter(x=>!/^On hold/.test(x)).length}if(bad.length){skipped.push({id:r.id,why:bad.join(', ')});return false}
    if(q.grp&&d6N(r.group)!==d6N(q.grp))return false;if(q.cur&&d6N(r.currency)!==d6N(q.cur))return false;return true});
  if(q.neg)usable.sort((a,b)=>(b.creditHold?1:0)-(a.creditHold?1:0));
  const added=[];let short=0;
  T.forEach(({c,t})=>{const kcol=src.key;const used=new Set(t.rows.map(r=>String((r.v||{})[kcol]||'')));const base=(t.rows.find(r=>r.id==='std')||t.rows[0]||{v:{}}).v;
    const pick=usable.filter(r=>!used.has(String(r.id))).slice(0,q.n);if(pick.length<q.n)short=Math.max(short,q.n-pick.length);
    if(q.verb==='replace'){const tgt=t.rows.find(r=>r.id==='std')||t.rows[0];if(tgt&&pick[0]){d6Fill(t,tgt,q.kind,pick[0]);tgt.d6={kind:q.kind,id:pick[0].id,at:new Date().toISOString(),live:!!d6Pool[q.kind].live};added.push({c:c.name,ids:[pick[0].id]})}return}
    pick.forEach(r=>{const v={...base,'Expected result':q.neg?'Blocked: the '+src.one+' is on hold':''};const row={id:`d6-${q.kind}-${r.id}`,kind:q.neg?'negative':'positive',v,d6:{kind:q.kind,id:r.id,at:new Date().toISOString(),live:!!d6Pool[q.kind].live}};d6Fill(t,row,q.kind,r);t.rows.push(row)});
    if(pick.length){t.updated=now();added.push({c:c.name,ids:pick.map(r=>r.id)})}});
  const tot=added.reduce((a,x)=>a+x.ids.length,0);
  if(tot){if(typeof log==='function')log(w,`Test data: ${tot} ${src.one} record${tot===1?'':'s'} added from ${d6Pool[q.kind].live?'D365':'the demo sandbox'} (“${String(text).slice(0,80)}”)`);d5Feed('Test data',`${tot} ${src.one} record${tot===1?'':'s'} added to ${added.length===1?added[0].c:d6Pl(added.length,'test')} from ${s.profile.name}`,s.profile.name)}
  return {q,src:src.n,added,skipped:skipped.slice(0,6),short,usable:usable.length,read:pool.length}}
function d6Fill(t,row,kind,r){const M=D6_SRC[kind].map;Object.entries(M).forEach(([col,f])=>{if(t.cols.some(c=>c.name===col)&&r[f]!=null&&r[f]!=='')row.v[col]=String(r[f])})}
async function d6CheckAll(w){const s=D5S();const T=d6Tables(w);const kinds=[...new Set(T.flatMap(x=>d6Kinds(x.t)))];await d6LoadPools(kinds);const le=s.profile.le;const issues=[];let n=0;
  T.forEach(({c,t})=>t.rows.forEach(r=>{const neg=/blocked|refused|not allowed|on hold/i.test((r.v||{})['Expected result']||'');d6Kinds(t).forEach(k=>{const val=String((r.v||{})[D6_SRC[k].key]||'');if(!val)return;n++;const rec=d6Pool[k].rows.find(x=>String(x.id)===val);
    if(!rec){issues.push({c:c.name,t:t.id,row:r.id,kind:k,val,why:`Not found in ${s.profile.name}`});return}const bad=d6Bad(k,rec,le,d6Pool);if(bad.length&&!(neg&&bad.every(b=>/^On hold/.test(b))))issues.push({c:c.name,t:t.id,row:r.id,kind:k,val,why:bad.join(', ')})})}));
  s.ui.dissues=issues;return {checked:n,issues}}
function d6Fix(){const s=D5S();const w=d6Ws();const is=s.ui.dissues||[];let fixed=0;const le=s.profile.le;
  is.forEach(x=>{const t=(w.author.tables||[]).find(y=>y.id===x.t);const row=t&&t.rows.find(r=>r.id===x.row);if(!row)return;const used=new Set(t.rows.map(r=>String((r.v||{})[D6_SRC[x.kind].key]||'')));
    const rec=(d6Pool[x.kind]||{rows:[]}).rows.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))).find(r=>!used.has(String(r.id))&&!d6Bad(x.kind,r,le,d6Pool).length);if(!rec)return;d6Fill(t,row,x.kind,rec);row.d6={kind:x.kind,id:rec.id,at:new Date().toISOString(),live:!!d6Pool[x.kind].live};fixed++});
  s.ui.dissues=[];if(fixed){d5Feed('Test data',`${fixed} test data value${fixed===1?'':'s'} replaced with valid records from ${s.profile.name}`,s.profile.name);if(typeof log==='function')log(w,`Test data: ${fixed} invalid value${fixed===1?'':'s'} replaced with valid D365 records`)}return fixed}
function d6DataView(){const s=D5S();const p=s.profile;const w=d6Ws();const T=w?d6Tables(w):[];const res=s.ui.dres;const ws=Object.values(st.workspaces).filter(x=>d6Tables(x).length);
  const sel=T.find(x=>x.t.id===s.ui.dtab)||T[0];const pools=Object.keys(D6_SRC).map(k=>({k,P:d6Pool[k]&&p&&d6Pool[k].sys===p.at?d6Pool[k]:null}));
  const srcRow=({k,P})=>{const S=D6_SRC[k];const ok=P?P.rows.filter(r=>!d6Bad(k,r,p&&p.le,d6Pool).length).length:null;const uses=T.filter(x=>x.t.cols.some(c=>c.name===S.key)).length;
    return `<tr><td><b>${esc(S.n)}</b></td><td><code>${esc(P&&P.entity||S.entity)}</code></td><td>${Object.keys(S.map).map(c=>`<span class="d6col">${esc(c)}</span>`).join('')}</td><td class="faint xs">${esc(S.checks.join(' · '))}</td><td>${P?`<b>${ok}</b> <span class="faint xs">usable of ${P.rows.length}</span>`:'<span class="faint xs">not read yet</span>'}</td><td class="faint xs">${uses?d6Pl(uses,'test'):'–'}</td></tr>`};
  return `<section class="panel d6ask"><div class="between"><div><h2>Ask for test data</h2><p class="faint sm">Avo reads records through the Dynamics 365 APIs, checks each one is usable, and writes only the values your tests need. Nobody copies values from screens.</p></div>${ws.length>1?`<select class="field d6sel" data-d6="dws">${ws.map(x=>`<option value="${x.id}" ${w&&w.id===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`:''}</div>
    ${!p?`<div class="d5note">${ico('alert',14)} <span>Connect your system first. <button class="d5link" data-act="hub-tab" data-v="system">Connect</button></span></div>`:!T.length?`<div class="d5note">${ico('alert',14)} <span>Build your test cases from the Fit Check first; their test data appears here. <button class="d5link" data-act="hub-tab" data-v="fit">Open the Fit Check</button></span></div>`:''}
    <div class="d6prompt"><input class="field" id="d6Ask" placeholder="Add 3 more customers" value="${esc(s.ui.dq||'')}" ${!p||!T.length?'disabled':''}><span class="d6for">${sel?`for <select class="field d6sel" data-d6="dtab">${T.map(x=>`<option value="${x.t.id}" ${x===sel?'selected':''}>${esc(x.c.name.replace(/^D365 /,''))}</option>`).join('')}</select>`:''}</span><button class="btn pri" data-act="d6-ask" ${!p||!T.length||s.ui.dbusy?'disabled':''}>${ico('spark',15)} ${s.ui.dbusy?'Reading D365…':'Get data'}</button></div>
    <div class="d6chips">${['Add 3 more customers','Add 2 customers in group 20','Add a customer on credit hold','Add 2 products with stock','Add 2 vendors','Check my test data'].map(x=>`<button class="d6chip" data-act="d6-ex" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    ${s.ui.derr?`<div class="d5warn">${ico('alert',14)} ${esc(s.ui.derr)}</div>`:''}
    ${res?d6Result(res):''}</section>
   ${sel?d6TableView(sel):''}
   <section class="panel"><div class="between"><h2>Where the data comes from</h2>${p?`<button class="btn sm" data-act="d6-pools">${ico('route',14)} ${p.live?'Read from D365':'Read from the demo sandbox'}</button>`:''}</div>
    <p class="faint xs">Each test-data column is mapped to the D365 record that owns it, so a new customer also brings its own group and currency. Records stay in memory${p&&p.live?' on this page':''}; only the mapped values are saved in your test data.</p>
    <table class="d5tbl d6src"><thead><tr><th>Business object</th><th>Data entity</th><th>Fills columns</th><th>Checks before use</th><th>Available</th><th>Used by</th></tr></thead><tbody>${pools.map(srcRow).join('')}</tbody></table></section>`}
function d6Result(r){if(r.checked!=null){const s=D5S();return `<div class="d6res ${r.issues.length?'warn':'ok'}">${ico(r.issues.length?'alert':'check',16)}<div class="grow"><b>${r.issues.length?`${d6Pl(r.issues.length,'value')} can’t be used`:`All ${r.checked} values checked are valid in D365`}</b>
    ${r.issues.slice(0,8).map(x=>`<div class="sm">${esc(x.c.replace(/^D365 /,''))}: <code>${esc(x.val)}</code> · ${esc(x.why)}</div>`).join('')}</div>${r.issues.length?`<button class="btn sm pri" data-act="d6-fix">Replace with valid records</button>`:''}</div>`}
  const tot=r.added.reduce((a,x)=>a+x.ids.length,0);
  return `<div class="d6res ${tot?'ok':'warn'}">${ico(tot?'check':'alert',16)}<div class="grow"><b>${tot?`${d6Pl(tot,'row')} added from ${esc(r.src.toLowerCase())}`:`No usable ${esc(r.src.toLowerCase())} left to add`}</b>
    ${r.added.map(x=>`<div class="sm">${esc(x.c.replace(/^D365 /,''))}: ${x.ids.map(i=>`<code>${esc(i)}</code>`).join(' ')}</div>`).join('')}
    ${r.short?`<div class="sm faint">${r.short} fewer than asked: only ${r.usable} usable record${r.usable===1?'':'s'} of ${r.read} read.</div>`:''}
    ${r.skipped.length?`<div class="xs faint">Left out: ${r.skipped.map(x=>`${esc(x.id)} (${esc(x.why)})`).join(' · ')}</div>`:''}</div></div>`}
function d6TableView({c,t}){const cols=t.cols.map(x=>x.name);const kinds=d6Kinds(t);const P=d6Pool;
  const nameOf=(k,v)=>{const r=P[k]&&P[k].rows.find(x=>String(x.id)===String(v));return r&&r.name?r.name:''};
  return `<section class="panel"><div class="between"><div><h2>${esc(c.name.replace(/^D365 /,''))}</h2><span class="faint xs">${d6Pl(t.rows.length,'row')} · ${t.rows.filter(r=>r.d6).length} from D365 · ${kinds.map(k=>`${esc(D6_SRC[k].key)} ← ${esc(D6_SRC[k].n)}`).join(' · ')||'no mapped columns'}</span></div><button class="btn sm" data-act="d6-open" data-v="${c.id}">Open in Author</button></div>
    <div class="d6tw"><table class="d5tbl d6tbl"><thead><tr><th>Row</th>${cols.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r=>`<tr class="${r.d6?'d6new':''}"><td class="faint xs">${esc(r.kind||r.id)}</td>${cols.map(x=>{const v=(r.v||{})[x];const k=kinds.find(k=>D6_SRC[k].key===x);const nm=k?nameOf(k,v):'';return `<td>${v===''||v==null?'<span class="faint">–</span>':esc(v)}${nm?`<div class="faint xs">${esc(nm)}</div>`:''}</td>`}).join('')}</tr>`).join('')}</tbody></table></div></section>`}

/* ---------- Plan start page: one calm form and the D365 status ---------- */
/* the original Plan start page is kept for business users */
function howFlow(){return howFlowBase25()}
function demoCard(){return demoCardBase25()}
function d6StatusCard(){const s=D5S();const p=s.profile;let I=null;try{I=d5Impact()}catch(e){}const T=d6DataStats();
  const row=(ic,l,v,tab,tone)=>`<button class="d6srow" data-act="d6-go" data-v="${tab}"><span class="d6sic">${ico(ic,16)}</span><span class="grow"><small>${esc(l)}</small><b class="${tone||''}">${esc(v)}</b></span>${ico('arrow',14)}</button>`;
  return `<section class="d6side" aria-label="Your Dynamics 365"><span class="d6k">${ico('chip',14)} Your Dynamics 365</span><h2>Ready-made D365 tests, checked on your system</h2>
   ${row('cog','System',p?`${p.name}${p.le?' · '+p.le:''}`:'Not connected','system',p?'':'d6mute')}
   ${row('target','Fit Check',s.fit?`${Math.round(s.fit.counts.ok/s.fit.results.length*100)}% of tests work as-is`:'Not run yet','fit',s.fit?'':'d6mute')}
   ${row('zap','Next update',I?`${I.verdict[1]} · ${I.upd.name}`:'–','impact')}
   ${row('db','Test data',T.rows?`${d6Pl(T.rows,'row')} in ${d6Pl(T.tables,'test')}`:'None yet','data',T.rows?'':'d6mute')}
   <button class="btn pri d6cta" data-act="nav-engine">${ico('chip',15)} Open the D365 engine</button>
   <p class="d6foot">${ico('shield',13)} Your data stays yours: Avo learns rules and patterns and never stores customer data in the Knowledge Hub.</p></section>`}

/* ---------- events (window capture runs before the engine’s own handlers) ---------- */
window.addEventListener('click',async e=>{const a=e.target.closest&&e.target.closest('[data-act]');if(!a||typeof st==='undefined'||!st||edAll())return;const act=a.dataset.act,v=a.dataset.v;
  const stop=()=>{e.stopImmediatePropagation();e.preventDefault()};const s=D5S();
  if(act==='nav-hub'){stop();st.view='hub';st.hubTab=d6Ids(D6_HUB).includes(s.ui.lastHub)?s.ui.lastHub:'std';save();render();return}
  if(act==='nav-engine'){stop();st.view='hub';st.hubTab=d6Ids(D6_ENG).includes(s.ui.lastEng)?s.ui.lastEng:'engine';save();render();return}
  if(act==='d5-goto'&&st.view!=='admin'){stop();if(v==='rules'){st.hubTab='org';s.ui.orgSub='rules'}else st.hubTab=v==='engine'&&!d6IsEng()?'std':v;save();render();return}
  if(act==='d5l-discover'){stop();await d6LiveDiscover();save();render();return}
  if(act==='d5-fit-connect'){s.ui.sysEdit=false;d6Pool={};return}
  if(!/^d6-/.test(act))return;stop();
  switch(act){
   case 'd6-go':st.view='hub';st.hubTab=v;break;
   case 'd6-change':s.ui.sysEdit=true;s.ui.sysEditAt=s.profile&&s.profile.at;st.hubTab='system';break;
   case 'd6-cancel':s.ui.sysEdit=false;s.ui.connErr='';break;
   case 'd6-refresh':{const p=s.profile;if(!p)break;if(!p.live){d6DemoConnect();d6Pool={};toast('Configuration read again.');break}
     if(!d5Secret){s.ui.sysEdit=true;s.ui.sysEditAt=p.at;st.hubTab='system';s.ui.connErr='Enter the client secret again: it is kept in memory only.';break}await d6LiveDiscover();break}
   case 'd6-feat':{const on=a.dataset.on==='1';s.cfgSet=s.cfgSet||{};const by=(typeof who==='function'?who():'')||'you';s.cfgSet[d6N(v)]={name:v,on,by,at:new Date().toISOString()};d5Feed('Release impact',`“${v}” confirmed ${on?'on':'off'} by ${by}`,'Your system');break}
   case 'd6-fit-report':s.ui.fitStep='report';break;
   case 'd6-ex':s.ui.dq=v;{const i=document.getElementById('d6Ask');if(i)i.value=v}save();return;
   case 'd6-ask':{const text=((document.getElementById('d6Ask')||{}).value||'').trim();s.ui.dq=text;s.ui.derr='';s.ui.dres=null;s.ui.dbusy=true;render();
     try{const r=await d6Ask(text);if(r.err)s.ui.derr=r.err;else s.ui.dres=r}catch(x){s.ui.derr=x.message}s.ui.dbusy=false;break}
   case 'd6-fix':{const n=d6Fix();s.ui.dres=null;toast(n?`${d6Pl(n,'value')} replaced with valid D365 records.`:'No valid replacement records were found.');break}
   case 'd6-pools':{s.ui.dbusy=true;render();try{await d6LoadPools(Object.keys(D6_SRC),true);s.ui.derr=''}catch(x){s.ui.derr=x.message}s.ui.dbusy=false;break}
   case 'd6-open':{const w=d6Ws();if(w){st.ws=w.id;w.author.selected=v;st.view='author'}break}
   default:return}
  save();render()},true);
window.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.d6||typeof st==='undefined'||!st)return;const s=D5S();
  if(t.dataset.d6==='dws'){s.ui.dws=t.value;s.ui.dtab='';s.ui.dres=null}else if(t.dataset.d6==='dtab'){s.ui.dtab=t.value;s.ui.dres=null}save();render()},true);
window.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='d6Ask'){e.preventDefault();const b=document.querySelector('[data-act="d6-ask"]');if(b&&!b.disabled)b.click()}},true);
