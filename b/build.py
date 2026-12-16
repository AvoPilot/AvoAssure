import re,sys,os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# ext23: the rsat2avo engine, bundled for the browser (same files as the rsat2avo command line)
def rsat_bundle():
    d=os.path.join(ROOT,'b','rsat2avo');ver=open(os.path.join(d,'VERSION')).read().strip()
    mods=['xml','xlsx','recording','params','convert','corpus','package','profile','report','pilot','api']
    parts=[]
    for m in mods:
        src=open(os.path.join(d,m+'.js')).read()
        assert '</script' not in src.lower(), m
        parts.append("D['%s']=function(module,exports,require){%s\n};" % (m,src))
    return ("const RSAT2AVO_VERSION=%s;const RSAT2AVO=(function(){const D={},C={};"
            "function req(n){if(n==='fs'||n==='path')throw new Error('Not available in the browser');if(/jszip/i.test(n))return window.JSZip;if(/package\\.json$/.test(n))return {version:RSAT2AVO_VERSION};"
            "const k=n.replace(/^\\.{1,2}\\//,'').replace(/\\.js$/,'');if(C[k])return C[k].exports;const m={exports:{}};C[k]=m;D[k](m,m.exports,req);return m.exports}"
            "%s return req('./api')})();" % (repr(ver).replace("'",'"'),'\n'.join(parts)))

s=open(os.path.join(ROOT,'b/base.html')).read()
def R(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:70],s.count(a)); s=s.replace(a,b)
R("async function rowsFromFile(file){const ext","async function rowsFromFileBase(file){const ext")
R("function addCaptured(w,it){","function addCapturedBase18(w,it){")
R("async function applyHuman(w,items){const m=st.modal;if(!m||m.type!=='live')return;m.recorded","async function applyHumanBase18(w,items){const m=st.modal;if(!m||m.type!=='live')return;m.recorded")
R("function settings(){st.settings","function settingsBase18(){st.settings")
# live run: send verify flag, report re-clicks / recovery
R("optional:!!p.s.optional,timeoutMs:settings().searchSecs*1000})","optional:!!p.s.optional,verify:settings().verify!==false,timeoutMs:settings().searchSecs*1000})")
R("if(r.ambiguous)p.note=(p.note?p.note+' · ':'')+'several matches; first used';m.idx++;continue}",
  "if(r.ambiguous)p.note=(p.note?p.note+' · ':'')+'several matches; first used';if(r.retries)p.note=(p.note?p.note+' · ':'')+'clicked again: the page wasn’t ready';if(r.recovered)p.note=(p.note?p.note+' · ':'')+'previous click repeated: it hadn’t opened';if(r.weak)p.note=(p.note?p.note+' · ':'')+'no visible change after the click';m.idx++;continue}",2)
R("let mc=[];if(want==='auto'||want==='manual'){if(rows&&rows.length)mc=casesFromRows(rows);","let mc=[];if((want==='auto'||want==='manual')&&ext!=='pdf'){try{mc=await parseManualFile(f)}catch(e){mc=[]}}if(!mc.length&&(want==='auto'||want==='manual')){if(rows&&rows.length)mc=casesFromRows(rows);")
R("else{const t=text||(rows||[]).map(x=>x.filter(Boolean).join('. ')).join('\\n');src.kind='doc'","else{const t=[text||'',(rows||[]).map(x=>x.filter(Boolean).join('. ')).join('\\n')].filter(Boolean).join('\\n');src.kind='doc'")
if(typeof_check:=False): pass
R("function rebuildRisks(w){rebuildRisksBase(w);const D=w.dyn;if(!D||!D.manual.length)return;","function rebuildRisksBase17(w){rebuildRisksBase(w);const D=w.dyn;if(!D||!D.manual.length)return;")
R("function slPackHTML(P){P=P||SLPACK;","function slPackHTMLBase19(P){P=P||SLPACK;")
R(""":'<div class="faint sm">Connecting to standard knowledge…</div>'}</div></section>""",""":hubPanelNote(w)}</div></section>""")
R("</style>\n</head>",".mrec::before{content:'';display:inline-block;width:9px;height:9px;border-radius:50%;background:#e5484d;margin-right:7px;vertical-align:1px;animation:pulse 1.2s infinite}.khd{border-top:1px solid var(--line);padding:8px 0}.khd summary{cursor:pointer;list-style:none;display:flex;gap:8px;align-items:baseline}.khg{display:grid;gap:6px;margin-top:8px}.khr{display:grid;grid-template-columns:170px 1fr;gap:10px;font-size:13px}.khr span{color:var(--muted);font-weight:600}.khr p{margin:0}@media(max-width:700px){.khr{grid-template-columns:1fr}}\n</style>\n</head>")
R("<b>${paused?'Paused: take your time':'Your turn'}</b>","<b class=\"mrec\">${paused?'Paused · Manually record':'Manually record'}</b>")
R("Every action is recorded below. Click <b>Continue</b> when you’re done.","Every action you take is recorded below and added at this point in the test. Click <b>Continue</b> when you’re done; the run carries on from the next step.")
R("""    <div class="setrow"><div><b>Human intervention wait time</b>""","""    <div class="setrow"><div><b>Pause between steps</b><p class="faint sm">A short pause before every step so pages keep up. Default is 0.3 seconds.</p></div>
     <div class="setctl"><span class="numwrap"><input type="number" id="setDelay" min="0" max="5" step="0.1" value="${(s.stepDelay===undefined?300:s.stepDelay)/1000}"><em>seconds</em></span></div></div>
    <div class="setrow"><div><b>Human intervention wait time</b>""")
R("s.searchSecs=sv;s.retry=true}","s.searchSecs=sv;const dv=parseFloat(document.getElementById('setDelay').value);s.stepDelay=isNaN(dv)?300:Math.round(Math.min(5,Math.max(0,dv))*1000);s.retry=true}")
R("if(act==='set-reset'){s.recWait=15;s.retry=true;s.searchSecs=10}","if(act==='set-reset'){s.recWait=15;s.retry=true;s.searchSecs=10;s.stepDelay=300}")
R("verify:settings().verify!==false,timeoutMs:","verify:settings().verify!==false,delayMs:settings().stepDelay===undefined?300:settings().stepDelay,timeoutMs:")
R("function stepWords(w,s){const e=s.el&&elById(w,s.el);const n=e?e.name:'';if(s.a==='Navigate')return `go to “${(s.val||'').split(/\\s*>\\s*/).pop()}”`;","function stepWords(w,s){const e=s.el&&elById(w,s.el);const n=e?e.name:'';if(s.a==='Navigate')return /^(https?:|\\$\\{)/.test(s.val||'')?`go to “${s.val}”`:`go to ${(s.val||'').split(/\\s*>\\s*/).map(x=>`“${x}”`).join(' › ')}`;")
R("if(r.weak)p.note=(p.note?p.note+' · ':'')+'no visible change after the click';","if(r.weak)p.note=(p.note?p.note+' · ':'')+'no visible change after the click';if(p.s.a==='Navigate'&&r.how)p.note=(p.note?p.note+' · ':'')+'reached by '+r.how;",2)
R('function renderSide(){',"function renderSide(){document.body.classList.toggle('noside',st.view==='execute'||st.view==='insights'||st.view==='migrate');")
ext=open(os.path.join(ROOT,'b/ext18.js')).read().replace('function clauseIR(c0,ctx,step){const c=c0','function clauseIRBase18(c0,ctx,step){const c=c0',1).replace('const clauseIRBase18=clauseIR;\n','')+'\n'+open(os.path.join(ROOT,'b/ext19.js')).read()+'\n'+open(os.path.join(ROOT,'b/ext20.js')).read()+'\n'+open(os.path.join(ROOT,'b/ext22.js')).read()+'\n'+rsat_bundle()+'\n'+open(os.path.join(ROOT,'b/ext23.js')).read()+'\n'+open(os.path.join(ROOT,'b/ext24.js')).read()+'\n'+open(os.path.join(ROOT,'b/ext25.js')).read()+'\n'+open(os.path.join(ROOT,'b/ext26.js')).read()
# ext22: RSAT migration packages through Author's Import JSON
R("async function importCases(w,file){try{const j=JSON.parse(await file.text());if(j.schema!=='pailot.testcases/1.0')throw 0;","async function importCasesBase22(w,file){try{const j=JSON.parse(await file.text());if(j.schema!=='pailot.testcases/1.0')throw 0;")
R("function stepIssue(w,s){if(s.a==='Library')return null;\n  if(NEEDS_EL(s.a)&&!s.el&&!(s.a==='Click'&&s.val)","function stepIssueBase22(w,s){if(s.a==='Library')return null;\n  if(NEEDS_EL(s.a)&&!s.el&&!(s.a==='Click'&&s.val)")
# ext23: Migrate workspace next to Knowledge Hub
R('<span>Knowledge Hub</span></button>','<span>Knowledge Hub</span></button>\n  <button class="hubbtn" id="migBtn" data-act="nav-migrate"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h11l-3-3"/><path d="M20 17H9l3 3"/></svg><span>Migrate</span></button>')
R('{create:viewCreate,hub:viewHub,plan:viewPlan,','{create:viewCreate,hub:viewHub,migrate:viewMigrate,plan:viewPlan,',2)
R("document.getElementById('hubBtn').classList.toggle('on',st.view==='hub');","document.getElementById('hubBtn').classList.toggle('on',st.view==='hub');{const mb=document.getElementById('migBtn');if(mb)mb.classList.toggle('on',st.view==='migrate')}",2)
R('</style>\n</head>',open(os.path.join(ROOT,'b/ext20.css')).read()+'\n'+open(os.path.join(ROOT,'b/ext24.css')).read()+'\n'+open(os.path.join(ROOT,'b/ext25.css')).read()+'\n'+open(os.path.join(ROOT,'b/ext26.css')).read()+'\n</style>\n</head>')
R("/* ---------- boot ---------- */",ext+"\n/* ---------- boot ---------- */")
# ext24: Dynamics 365 engine and the D365 edition
R("function viewHub(){let h=viewHubBase();const ids=Object.keys(PACKS);","function viewHubPacks24(){let h=viewHubBase();const ids=Object.keys(PACKS);")
R("const tabs=[['standard','layers','Standard'],['org','user','Organization'],['project','grid','Projects'],['specs','docs','Specs library']];","const tabs=hubTabs24([['standard','layers','Standard'],['org','user','Organization'],['project','grid','Projects'],['specs','docs','Specs library']]);")
R("${APPLIST.map(a=>`<label class=\"msopt\">","${appsShown().map(a=>`<label class=\"msopt\">")
R("function mgTool(){const g=st=>MG_TOOLS","function mgToolBase23(){const g=st=>MG_TOOLS")
R("env:xEnvVars(w,L)},20000)","env:xEnvVars(w,L),reuseSignIn:!!cfg.reuseSignIn},20000)")
R("${ico('layers',14)} Infor SyteLine, D365, SAP and more","${ico('layers',14)} ${edAll()?'Infor SyteLine, D365, SAP and more':'Dynamics 365 Finance & Operations and CE'}")
# ext25: CIO-ready D365 edition: the engine as its own area, live configuration, test data from D365
R("function howFlow(){\n  const S=","function howFlowBase25(){\n  const S=")
R("function demoCard(){const st_=","function demoCardBase25(){const st_=")
R("Naming the process sharpens planning. For Infor SyteLine, the matching standard flow and its rules are loaded from the Knowledge Hub.","${edAll()?'Naming the process sharpens planning. For Infor SyteLine, the matching standard flow and its rules are loaded from the Knowledge Hub.':'Naming the process loads its standard Dynamics 365 flow and your business rules from the Knowledge Hub.'}")
R('<span>Knowledge Hub</span></button>\n  <button class="hubbtn" id="migBtn"','<span>Knowledge Hub</span></button>\n  <button class="hubbtn" id="engBtn" data-act="nav-engine"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/></svg><span>D365 engine</span></button>\n  <button class="hubbtn" id="migBtn"')
R("document.getElementById('hubBtn').classList.toggle('on',st.view==='hub');","document.getElementById('hubBtn').classList.toggle('on',st.view==='hub'&&!d6IsEng());{const eb=document.getElementById('engBtn');if(eb){eb.style.display=edAll()?'none':'';eb.classList.toggle('on',d6IsEng())}}",2)
# ext26: admin panel and the business-user flow (D365 edition)
R("function viewCreate(){\n","function viewCreateBase26(){\n",2)
R("function viewPlan(){\n  const w=W(),u=U();","function viewPlanBase26(){\n  const w=W(),u=U();")
R("function vData(w,A){const t=","function vDataBase26(w,A){const t=")
R("function renderLogin(){\n  document.body","function renderLoginBase26(){\n  document.body")
R("function startSession(u,method){const rem=","function startSessionBase26(u,method){const rem=")
R("function renderTop(){const u=me();const sv=stagesOf(u);","function renderTopBase26(){const u=me();const sv=stagesOf(u);")
R("function d5LiveFinish(w,run){","function d5LiveFinishBase26(w,run){")
R("function d5Feed(kind,text,src){","function d5FeedBase26(kind,text,src){")
R("{create:viewCreate,hub:viewHub,migrate:viewMigrate,","{create:viewCreate,hub:viewHub,migrate:viewMigrate,admin:viewAdmin26,",2)
R("st.view==='migrate');","st.view==='migrate'||st.view==='admin');")
open(os.path.join(ROOT,'b/pailot.html'),'w').write(s)
m=re.search(r'<script>([\s\S]*)</script>\s*</body>',s); open(os.path.join(ROOT,'b/a.js'),'w').write(m.group(1))
