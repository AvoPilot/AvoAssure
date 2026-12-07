import re,sys
s=open('/mnt/user-data/outputs/avo-assure.html').read()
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
ext=open('/home/claude/b/ext18.js').read()
R("/* ---------- boot ---------- */",ext+"\n/* ---------- boot ---------- */")
open('/home/claude/avo/index.new.html','w').write(s)
m=re.search(r'<script>([\s\S]*)</script>\s*</body>',s); open('/home/claude/avo/a.js','w').write(m.group(1))
