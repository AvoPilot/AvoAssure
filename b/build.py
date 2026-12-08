import re,sys,os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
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
R('function renderSide(){',"function renderSide(){document.body.classList.toggle('noside',st.view==='execute'||st.view==='insights');")
ext=open(os.path.join(ROOT,'b/ext18.js')).read().replace('function clauseIR(c0,ctx,step){const c=c0','function clauseIRBase18(c0,ctx,step){const c=c0',1).replace('const clauseIRBase18=clauseIR;\n','')+'\n'+open(os.path.join(ROOT,'b/ext19.js')).read()+'\n'+open(os.path.join(ROOT,'b/ext20.js')).read()+'\n'+open(os.path.join(ROOT,'b/ext21.js')).read()
# ext21: SAP Cloud ALM work items
R("function workPanel(w,u){if(bridgeOK===null)","function workPanelBase21(w,u){if(bridgeOK===null)")
R("else if(T.na)body=connForm(tk);","else if(T.na||T.pubNa)body=T.pubNa?`<div class=\"lvbanner\">${ico('alert',16)}<span>${esc(T.pubNa)}</span></div>`:connForm(tk);")
R("['work','list','Work items','Azure DevOps, Jira, Zephyr, Xray']","['work','list','Work items','Azure DevOps, Jira, Zephyr, Xray, Cloud ALM']")
R("c.items=l.items;c.ok=true;c.busy=false;","c.items=l.items;c.tenant=t.tenant||'';c.ok=true;c.busy=false;")
R('</style>\n</head>',open(os.path.join(ROOT,'b/ext20.css')).read()+'\n</style>\n</head>')
R("/* ---------- boot ---------- */",ext+"\n/* ---------- boot ---------- */")
open(os.path.join(ROOT,'b/pailot.html'),'w').write(s)
m=re.search(r'<script>([\s\S]*)</script>\s*</body>',s); open(os.path.join(ROOT,'b/a.js'),'w').write(m.group(1))
