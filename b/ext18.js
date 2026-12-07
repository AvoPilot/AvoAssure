/* ===== ext18: manual test cases → faithful executable steps (any document layout) ===== */

/* ---------- read a Word file as tables + paragraphs ---------- */
async function docxParts(file){if(!window.JSZip)throw new Error('zip');const z=await JSZip.loadAsync(await file.arrayBuffer());const xml=await z.file('word/document.xml').async('string');const d=new DOMParser().parseFromString(xml,'application/xml');const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const body=d.getElementsByTagNameNS(NS,'body')[0];const tables=[],paras=[];
  const cellText=tc=>[...tc.getElementsByTagNameNS(NS,'p')].map(p=>[...p.getElementsByTagNameNS(NS,'t')].map(t=>t.textContent).join('')).filter(x=>x.trim()).join(' ').replace(/\s+/g,' ').trim();
  [...(body?body.childNodes:[])].forEach(n=>{if(n.localName==='tbl'){tables.push({at:paras.length,rows:[...n.getElementsByTagNameNS(NS,'tr')].map(tr=>[...tr.getElementsByTagNameNS(NS,'tc')].map(cellText))})}
    else if(n.localName==='p'){const t=[...n.getElementsByTagNameNS(NS,'t')].map(t=>t.textContent).join('').replace(/\s+/g,' ').trim();if(t)paras.push(t)}});
  return {tables,paras}}
async function rowsFromFile(file){const ext=(file.name.split('.').pop()||'').toLowerCase();
  if(ext==='docx'){const p=await docxParts(file);return p.tables.length?{rows:p.tables.flatMap(t=>t.rows),tables:p.tables,paras:p.paras,text:p.paras.join('\n')}:{text:p.paras.join('\n'),paras:p.paras}}
  return rowsFromFileBase(file)}

/* ---------- find the step table, test data and title, whatever the column wording ---------- */
const MH={step:/^(step|steps|step\s*(no\.?|#|number|id)|#|s\.?\s*no\.?|sl\.?\s*no\.?|no\.?|seq(uence)?)$/i,act:/(action|procedure|step\s*description|description|test\s*steps?|step\s*details|instruction|activity|what to do)/i,exp:/expected/i,data:/^(test\s*)?data$|^input( data)?$|^data\s*\/\s*input/i,tc:/^(test\s*case(\s*(id|name|title))?|tc\s*(id|#|no\.?)?|scenario( id| name)?)$/i};
const SECRETKEY=/pass(word)?|pwd|passcode|\bpin\b|secret|token/i;
const isNum=v=>/^\s*(step\s*)?\d+(\.\d+)*[.)]?\s*$/i.test(v||'');
/* choose columns from the header AND the cells under it: the action is the wordy column, the step number the numeric one */
function stepHeader(r,_i,all){const h=r.map(c=>(c||'').trim());if(h.filter(Boolean).length<2)return null;
  const body=Array.isArray(all)&&typeof _i==='number'?all.slice(_i+1,_i+40):[];
  const stat=h.map((_,i)=>{const v=body.map(x=>(x[i]||'').trim()).filter(Boolean);return {num:v.length?v.filter(isNum).length/v.length:0,len:v.length?v.reduce((a,b)=>a+b.length,0)/v.length:0,n:v.length}});
  const isExp=i=>MH.exp.test(h[i]),isData=i=>MH.data.test(h[i]),isTc=i=>MH.tc.test(h[i])&&!/^step/i.test(h[i]);
  const actLike=h.map((c,i)=>i).filter(i=>(MH.act.test(h[i])||/\bsteps?\b/i.test(h[i]))&&!isExp(i)&&!isData(i)&&!isTc(i));
  if(!actLike.length)return null;
  const ei=h.findIndex((c,i)=>isExp(i));
  let ai=actLike.filter(i=>stat[i].num<.6).sort((a,b)=>stat[b].len-stat[a].len)[0];
  if(ai===undefined&&body.length){ai=h.map((c,i)=>i).filter(i=>!isExp(i)&&!isTc(i)&&stat[i].num<.6).sort((a,b)=>stat[b].len-stat[a].len)[0]}
  if(ai===undefined)ai=actLike[0];
  let ni=h.findIndex((c,i)=>i!==ai&&(MH.step.test(c)||/^(test\s*)?step\s*(no\.?|#|number|id)?$/i.test(c))&&(!body.length||stat[i].num>=.6));
  if(ni<0&&body.length)ni=h.findIndex((c,i)=>i!==ai&&stat[i].num>=.8&&stat[i].n>1);
  if(ni<0&&ei<0)return null;
  const tcs=h.map((c,i)=>i).filter(i=>isTc(i)&&i!==ni&&i!==ai);const tcId=tcs.find(i=>/id|#|no\b/i.test(h[i]));const tcName=tcs.find(i=>/name|title|scenario|summary/i.test(h[i]));
  return {n:ni,act:ai,exp:ei,data:h.findIndex((c,i)=>i!==ai&&isData(i)),tc:tcId!==undefined?tcId:tcs[0]!==undefined?tcs[0]:-1,tcName:tcName!==undefined&&tcName!==tcId?tcName:-1}}
function kvPairs(rows){const out=[];rows.forEach(r=>{const c=r.map(x=>(x||'').trim());for(let i=0;i+1<c.length;i+=2){if(c[i]&&c[i].length<=48)out.push([c[i].replace(/[:*]+$/,'').trim(),c[i+1]])}});return out}
function casesFromTables(tables,paras,fileName){const cases=[];const meta={};const data={};let title=null;
  tables.forEach(t=>{const rows=t.rows.filter(r=>r.some(c=>(c||'').trim()));if(!rows.length)return;
    const hi=rows.findIndex((r,i)=>stepHeader(r,i,rows));
    if(hi>=0){const H=stepHeader(rows[hi],hi,rows);let cur=null;const head=(paras[t.at-1]||'').trim();
      const start=()=>{cur={title:null,steps:[],dataIn:{},head:/^(tc|test\s*case|scenario)\b|^[A-Z]{2,}[-_]?\d+/i.test(head)&&head.length<=140?head:null};cases.push(cur)};
      let lastN=0;
      rows.slice(hi+1).forEach(r=>{const c=r.map(x=>(x||'').trim());if(c.join('|')===rows[hi].map(x=>(x||'').trim()).join('|'))return;
        const tcv=H.tc>=0?c[H.tc]:'';const tname=H.tcName>=0?c[H.tcName]:'';const key=[tcv,tname].filter(Boolean).join(': ');
        const num=H.n>=0?parseInt((c[H.n]||'').replace(/\D+/g,''),10):NaN;
        if(key&&(!cur||cur.key!==key)){start();cur.key=key;cur.title=key;lastN=0}
        else if(!key&&cur&&cur.steps.length&&!isNaN(num)&&num<=lastN&&num<=1){start();lastN=0}/* numbering restarts: next test case */
        if(!cur)start();
        const act=c[H.act];if(!act||isNum(act))return;if(!isNaN(num))lastN=num;
        cur.steps.push({n:(H.n>=0&&c[H.n])||String(cur.steps.length+1),action:act,expected:H.exp>=0?c[H.exp]||'':'',data:H.data>=0?c[H.data]||'':''})});
      return}
    /* test data: a Field / Value table, or key–value pairs under a Test Data heading */
    const h0=rows[0].map(x=>(x||'').toLowerCase());const isData=rows[0].length>=2&&/field|parameter|data item|name|variable/.test(h0[0])&&/data|value/.test(h0[1]||'');
    const before=(paras[t.at-1]||'').toLowerCase();
    if(isData||/test data|data set|input data/.test(before)){(isData?rows.slice(1):rows).forEach(r=>{const k=(r[0]||'').trim().replace(/[:*]+$/,''),v=(r[1]||'').trim();if(k&&v)data[k]=v});return}
    kvPairs(rows).forEach(([k,v])=>{if(v)meta[k.toLowerCase()]=v})});
  if(!cases.length)return [];
  const id=meta['test case id']||meta['tc id']||meta['id']||meta['test id']||'';
  title=meta['title']||meta['test case name']||meta['test case title']||meta['test scenario']||meta['scenario']||meta['name']||null;
  if(!title){const skip=/^(manual )?test cases?$|^\d+[.)]\s|^(test )?(objective|data|steps|procedure|pre-?conditions?|post|overall|expected|pass criteria|application note)/i;title=(paras.find(p=>p.length>=8&&p.length<=120&&!skip.test(p)&&!/[.:]$/.test(p))||'').trim()||null}
  const after=k=>{const i=paras.findIndex(p=>new RegExp('^(\\d+[.)]\\s*)?'+k,'i').test(p));return i>=0&&paras[i+1]&&!/^\d+[.)]\s/.test(paras[i+1])?paras[i+1]:''};
  const objective=meta['objective']||after('(test )?objective');const pre=meta['preconditions']||meta['pre-conditions']||after('pre-?conditions?');
  const app=meta['application']||meta['system']||meta['application under test']||'';
  Object.keys(data).forEach(k=>{if(SECRETKEY.test(k))data[k]='${PASSWORD}'});
  const multi=cases.filter(c=>c.steps.length).length>1;
  return cases.map((c,i)=>{const t=c.title||c.head||(title?(multi?`${title} (${i+1})`:title):null)||(fileName||'Manual test').replace(/\.[^.]+$/,'').replace(/[_]+/g,' ')+(multi?` (${i+1})`:'');return {title:(id&&cases.length===1&&!t.includes(id)?`${id}: ${t}`:t),steps:c.steps,data:{...data,...c.dataIn},objective,pre,app,module:meta['module']||''}}).filter(c=>c.steps.length)}

/* plain text: also pick up “Field: value” test data lines */
async function parseManualFileBase(file){const r=await rowsFromFile(file);let cs=[];
  if(r.tables)cs=casesFromTables(r.tables,r.paras||[],file.name);
  if(!cs.length&&r.rows){cs=casesFromTables([{at:0,rows:r.rows}],[],file.name);if(!cs.length)cs=casesFromRows(r.rows);if(!cs.length){const hi=r.rows.findIndex(stepHeader);if(hi>=0)cs=casesFromTables([{at:0,rows:r.rows}],[],file.name)}}
  if(!cs.length){const t=r.text||'';const rows=rowsFromText(t);cs=(rows&&casesFromRows(rows).length)?casesFromRows(rows):(rows&&rows.findIndex(stepHeader)>=0?casesFromTables([{at:0,rows}],[],file.name):casesFromPlainText(t))}
  return cs}

/* ---------- one manual step → executable steps ---------- */
const VERBS='click|tap|press|select|choose|pick|enter|type|input|key in|fill in|provide|set|verify|check|confirm|ensure|validate|navigate|go to|open|launch|search|fetch|capture|record|note|read|get|save|store|retrieve|close|refresh|wait|log ?in|sign ?in|log ?out|sign ?out|scroll|double-click|right-click|expand|collapse|submit|clear';
const tidy=s=>(s||'').replace(/[“”"']/g,'').replace(/\s+/g,' ').trim();
const stripLead=s=>{let p;do{p=s;s=s.replace(/^(?:the|a|an|valid|new|required|generated|created|correct|resulting)\s+/i,'')}while(s!==p);return s};
const fieldName=s=>cap(stripLead(tidy(s)).replace(/\s+(?:field|box|text ?box|input|textbox|value|dropdown|drop-down|lookup|combo ?box)$/i,'').trim());
const uiName=s=>cap(tidy(s).replace(/^(?:on|the)\s+/ig,'').replace(/^(?:the)\s+/i,'').replace(/\s+(?:button|option|link|menu item|icon|tile|tab|item|entry|menu option|from the menu|from the list)$/i,'').replace(/\s+(?:in|on|from) the (?:application list|list|menu|page|screen|toolbar|ribbon|action pane)$/i,'').trim());
function splitClauses(a){const re=new RegExp(`\\s*(?:;|,?\\s+then\\s+|,\\s+and\\s+(?=(?:${VERBS})\\b)|\\s+and\\s+(?=(?:${VERBS})\\b)|,\\s*(?=(?:${VERBS})\\b))\\s*`,'i');return a.split(re).map(x=>x.trim()).filter(Boolean)}
function dataValueIn(text,ctx){/* find a test-data value mentioned in the step: the longest one wins */
  let best=null;Object.entries(ctx.data||{}).forEach(([k,v])=>{if(!v||v.length<1||SECRETKEY.test(k)||/\$\{/.test(v))return;const rx=new RegExp(`(^|[\\s:="'“(])${v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?=$|[\\s,.;"'”)])`,'i');if(rx.test(text)&&(!best||v.length>best.v.length))best={k,v}});return best}
function outputRef(text,ctx){const t=text.toLowerCase();for(const o of ctx.outs){const al=[o.name,...o.alias].map(x=>x.toLowerCase());if(al.some(a=>t.includes(a))&&/generated|created|saved|captured|recorded|fetched|from step|above|previous|new|the same/.test(t))return o.name;if(al.some(a=>new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`).test(t))&&/\b(number|no|id)\b/.test(t))return o.name}return null}
function addOutput(raw,ctx,again){let n=tidy(raw).replace(/\s+(?:displayed|shown|that appears|which appears)\b.*$/i,'').replace(/\s+(?:in|on|from) the .+$/i,'').replace(/\s+again$/i,'');const alias=[];
  n=n.replace(/\(([A-Z]{2,6})\)\s*(\w+)?/g,(m,ac,w)=>{if(w)alias.push(`${ac} ${w}`);return w||''}).replace(/\s+/g,' ').trim();n=fieldName(n);
  let name=n;const prior=again&&ctx.outs.slice().reverse().find(o=>{const a=o.name.toLowerCase(),b=n.toLowerCase();return a===b||a.endsWith(b)||b.endsWith(a)});if(prior){n=prior.name;name=n}
  if(ctx.outs.some(o=>o.name.toLowerCase()===name.toLowerCase())){name=again||ctx.refreshed?`${n} after refresh`:`${n} 2`;let i=2;while(ctx.outs.some(o=>o.name.toLowerCase()===name.toLowerCase()))name=`${n} ${++i}`}
  ctx.outs.push({name,alias});return name}
function enterIR(field,value,ctx,raw){const scr=ctx.screen;field=fieldName(field||'');
  if(/\b(wrong|invalid|incorrect|bad|expired)\s+password/i.test(raw||'')){return {a:'Enter',screen:scr,el:{name:'Password',type:'textbox'},col:'Wrong password',example:'Wrong#Pass1'}}
  if(SECRETKEY.test(field)||SECRETKEY.test(raw||'')){return {a:'Enter',screen:scr,el:{name:field&&!/credential|store/i.test(field)?field:'Password',type:'textbox'},val:'${PASSWORD}'}}
  const out=outputRef(`${raw||''} ${value||''}`,ctx);if(out&&(!value||!/^\d{3,}$|^[A-Z0-9-]{3,}$/.test(value)||/generated|created/i.test(raw||'')))return {a:'Enter',screen:scr,el:{name:/generated|created|^co |\bco number/i.test(raw||'')||!field?out:field,type:'textbox'},val:`{{${out}}}`};
  if(/^\$\{\w+\}$/.test(value||''))return {a:'Enter',screen:scr,el:{name:field,type:'textbox'},val:value};
  const hit=value?Object.entries(ctx.data).find(([k,v])=>v===value&&!SECRETKEY.test(k)):null;
  const col=hit?hit[0]:field||'Value';return {a:'Enter',screen:scr,el:{name:field||col,type:/quantity|qty|amount|price|number of/i.test(field)?'number':'textbox'},col:cap(col),example:value||(ctx.data[col]||'')}}
function clauseIR(c0,ctx,step){const c=c0.replace(/[.;\s]+$/,'').replace(/\s+on the keyboard$|\s+(?:from|using) (?:the )?keyboard$/i,'').trim();let x;const ir=[];const scr=()=>ctx.screen;
  /* open the application */
  if((x=c.match(/^(?:launch|open|start|access|navigate to|go to|browse to|load)\s+(?:the\s+)?(.*?)(?:\s+(?:using|with|via|at)\s+(?:the\s+)?(.+))?$/i))&&(/\b(url|application|app|site|portal|browser|login page|web ?page|environment)\b/i.test(c)||/https?:\/\//i.test(c))){const url=(c.match(/https?:\/\/\S+/)||[])[0];ctx.screen='Start page';ir.push({a:'Navigate',val:url||'${BASE_URL}'});return ir}
  if((x=c.match(/^(?:navigate to|go to)\s+(.+>.+)$/i))){const path=x[1].trim();ctx.screen=cap(path.split(/\s*>\s*/).pop());ir.push({a:'Navigate',val:path});return ir}
  /* keyboard */
  if((x=c.match(/^(?:press|hit|use)\s+(?:the\s+)?(.+?)(?:\s+keys?)?(?:\s+(?:combination|shortcut))?$/i))&&/^(ctrl|control|alt|shift|enter|return|tab|esc|escape|delete|del|space|f\d{1,2}|win|cmd)\b/i.test(x[1].trim())){ir.push({a:'Press',val:keysOf(x[1].replace(/\s+key$/i,''))});return ir}
  /* sign in */
  if((x=c.match(/^(?:log ?in|sign ?in|login)(?:\s+to\s+(?:the\s+)?[\w ]+?)?(?:\s+(?:as|with)\s+(?:user(?:name)?\s+)?(\S+))?(?:\s+(?:and|with)\s+password.*)?$/i))){ctx.screen=ctx.screen||'Sign in';ir.push(enterIR('User name',x[1]||ctx.data['User Name']||ctx.data['Username']||'',ctx,'user name'));ir.push(enterIR('Password','',ctx,'password'));ir.push({a:'Click',screen:scr(),el:{name:'Sign in',type:'button'}});return ir}
  if(/^(?:log ?out|sign ?out|logout)\b/i.test(c)){ir.push({a:'Click',screen:scr(),el:{name:'Sign out',type:'button'}});return ir}
  /* data entry */
  if(/^(?:enter|type|input|key in|fill in|provide|populate)\b/i.test(c)){let body=c.replace(/^(?:enter|type|input|key in|fill in|provide|populate)\s+/i,'');
    if(SECRETKEY.test(body)){ir.push(enterIR('Password','',ctx,body));return ir}
    if((x=body.match(/^(.+?)\s+(?:in|into|on)\s+(?:the\s+)?(.+?)(?:\s+(?:field|box|textbox|input))?$/i))&&!/^(?:the )?(?:generated|created)/i.test(x[2])){ir.push(enterIR(x[2],tidy(x[1]),ctx,c));ctx.lastField=fieldName(x[2]);return ir}
    if((x=body.match(/^(?:the\s+)?(.+?)\s*[:=]\s*(.+)$/))){ir.push(enterIR(x[1],tidy(x[2]),ctx,c));return ir}
    if((x=body.match(/^(.+?)\s+(?:as|with|to)\s+(.+)$/i))&&!/\bnumber$/i.test(x[1])){ir.push(enterIR(x[1],tidy(x[2]),ctx,c));return ir}
    const dv=dataValueIn(body,ctx);if(dv){const f=body.replace(new RegExp(`\\s*["“']?${dv.v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}["”']?\\s*`),' ').trim();ir.push(enterIR(f||dv.k,dv.v,ctx,c));return ir}
    if((x=body.match(/^(.+?)\s+["“']([^"”']+)["”']$/))){ir.push(enterIR(x[1],x[2],ctx,c));return ir}
    if((x=body.match(/^(.+?)\s+((?:[A-Z0-9][\w./-]*)(?:\s+[A-Z0-9][\w./-]*)*)$/))&&/\d|^[A-Z]{2,}/.test(x[2])&&!/^(?:the\s+)?generated/i.test(x[1])){ir.push(enterIR(x[1],x[2],ctx,c));return ir}
    ir.push(enterIR(body,'',ctx,c));return ir}
  if((x=c.match(/^(?:in|on|into)\s+(?:the\s+)?(.+?)(?:\s+(?:field|box|textbox|input|window|dialog))?\s*,?\s*(?:enter|type|key in|input)\s+(.+)$/i))){const f=fieldName(x[1]);ir.push(enterIR(f,tidy(x[2]),ctx,c));ctx.searchField=/search/i.test(f)?f:ctx.searchField;return ir}
  if((x=c.match(/^clear\s+(?:the\s+)?(.+)$/i))){ir.push({a:'Enter',screen:scr(),el:{name:fieldName(x[1]),type:'textbox'},val:''});return ir}
  /* search for a program / transaction / record */
  if((x=c.match(/^search\s+(?:for\s+)?(?:the\s+)?(?:(transaction|program|screen|application|app|menu|record)\s+)?(.+?)(?:\s+in\s+(?:the\s+)?(.+?))?$/i))){const v=tidy(x[2]);const field=x[3]?fieldName(x[3]):ctx.searchField||'Search';const e=enterIR(field,v,ctx,c);ir.push(e);ir.push({a:'Press',screen:scr(),el:e.el,val:'Enter'});if(/^[A-Z]{2,4}\d{2,4}$/.test(v))ctx.screen=v;return ir}
  /* set X to Y */
  if((x=c.match(/^set\s+(?:the\s+)?(.+?)\s+(?:to|as)\s+(.+)$/i))){const f=fieldName(x[1]);const hit=Object.entries(ctx.data).find(([k,v])=>v===tidy(x[2]));ir.push({a:'Select',screen:scr(),el:{name:f,type:'dropdown'},col:hit?hit[0]:f,example:tidy(x[2])});return ir}
  /* select: a value in a field, or an option / menu entry to click */
  if((x=c.match(/^(?:select|choose|pick)\s+(?:the\s+)?(.+?)\s+(?:from|in)\s+(?:the\s+)?(.+?)(?:\s+(?:dropdown|drop-down|list|field|lookup|menu))?$/i))&&!/\b(application list|list of applications|menu)$/i.test(x[2])){const v=tidy(x[1]);const f=fieldName(x[2]);const hit=Object.entries(ctx.data).find(([k,vv])=>vv===v);ir.push({a:'Select',screen:scr(),el:{name:f,type:'lookup'},col:hit?hit[0]:f,example:v});return ir}
  if((x=c.match(/^(?:select|choose|pick)\s+(?:the\s+)?(.+?)\s*[:=]\s*(.+)$/i))){const f=fieldName(x[1]);ir.push({a:'Select',screen:scr(),el:{name:f,type:'lookup'},col:f,example:tidy(x[2])});return ir}
  if((x=c.match(/^(?:select|choose|pick|click|tap|press|double-click|right-click)\s+(?:on\s+)?(?:the\s+)?(.+)$/i))){const raw=x[1];if(/^(?:check ?box|checkbox)\s+/i.test(raw)||/\s+check ?box$/i.test(raw)){ir.push({a:'Select',screen:scr(),el:{name:uiName(raw.replace(/check ?box/i,'')),type:'checkbox'},val:'checked'});return ir}
    const name=uiName(raw.replace(/\s+to\s+(?:open|go|navigate|continue|proceed|save|submit).*$/i,''));ir.push({a:'Click',screen:scr(),el:{name,type:/ tab$/i.test(raw)?'tab':'button'}});if(/^(?:sign ?in|log ?in|login)$/i.test(name))ctx.signedIn=true;return ir}
  /* checks */
  if((x=c.match(/^(?:verify|check|confirm|ensure|validate|make sure)\s+(?:that\s+)?(?:the\s+)?(.+?)\s+(?:exists|is\s+(?:shown|displayed|visible|present|available|listed|enabled)|are\s+(?:shown|displayed|visible|present|available|listed)|appears?|is there)(?:\s+(?:in|on|under)\s+(?:the\s+)?.+)?$/i))){ir.push({a:'Verify',screen:scr(),el:{name:uiName(x[1]),type:'label'},val:'is shown'});return ir}
  if((x=c.match(/^(?:verify|check|confirm|ensure|validate|make sure)\s+(?:that\s+)?(?:the\s+)?(.+?)\s+(?:is|equals|shows|displays|contains|=|has)\s+(?:the\s+(?:value\s+)?)?(.+)$/i))){const f=fieldName(x[1]);const v=tidy(x[2]);const out=outputRef(v,ctx);ir.push({a:'Verify',screen:scr(),el:{name:f,type:'label'},val:out?`{{${out}}}`:v});return ir}
  if((x=c.match(/^(?:verify|check|confirm|ensure|validate)\s+(?:that\s+)?(?:the\s+)?(.+)$/i))){ir.push({a:'Verify',screen:scr(),el:{name:uiName(x[1]),type:'label'},val:'is shown'});return ir}
  /* read values into outputs */
  if((x=c.match(/^(?:fetch|capture|record|note(?: down)?|read|get|save|store|retrieve|copy|extract)(?:\s+and\s+(?:record|note|save|store|capture))?\s+(?:the\s+)?(.+)$/i))){const again=/\bagain\b/i.test(x[1]);const raw=x[1].replace(/^(?:generated|created|new|resulting|latest|current)\s+/i,'');const out=addOutput(raw,ctx,again);ir.push({a:'Extract',screen:scr(),el:{name:out.replace(/ (after refresh|\d+)$/,''),type:'label'},out});return ir}
  /* windows */
  if((x=c.match(/^close\s+(?:the\s+)?(.*?)(?:\s+(window|tab|dialog|screen|program|form|panel|popup))?$/i))){ir.push({a:'Click',screen:x[1]?cap(x[1]):scr(),el:{name:'Close',type:'button'}});return ir}
  if((x=c.match(/^refresh\s*(?:the\s+)?(.*)$/i))){ctx.refreshed=true;ir.push({a:'Click',screen:x[1]?cap(x[1].replace(/\s+(tab|window|screen|page)$/i,'')):scr(),el:{name:'Refresh',type:'button'}});return ir}
  if((x=c.match(/^(?:expand|collapse)\s+(?:the\s+)?(.+)$/i))){ir.push({a:'Click',screen:scr(),el:{name:uiName(x[1]),type:'button'}});return ir}
  if((x=c.match(/^wait\s+(?:for\s+)?(\d+)\s*(?:s|sec|secs|seconds)$/i))){ir.push({a:'Wait',val:x[1]});return ir}
  if((x=c.match(/^wait\s+(?:for|until)\s+(?:the\s+)?(.+?)(?:\s+(?:to\s+)?(?:appear|load|be displayed|is displayed|opens?))?$/i))){ir.push({a:'Verify',screen:scr(),el:{name:uiName(x[1]),type:'label'},val:'is shown'});return ir}
  if((x=c.match(/^submit\b\s*(?:the\s+)?(.*)$/i))){ir.push({a:'Click',screen:scr(),el:{name:'Submit',type:'button'}});return ir}
  if((x=c.match(/^open\s+(?:the\s+)?(.+)$/i))){ir.push({a:'Click',screen:scr(),el:{name:uiName(x[1]),type:'button'}});return ir}
  ir.push({a:'Manual',val:c});return ir}
/* expected results set the screen name for the next steps (and become checks where they name a value) */
function expectIR(e,ctx){const out=[];(e||'').split(/;\s*|\.\s+(?=[A-Z])/).map(s=>s.trim().replace(/\.$/,'')).filter(Boolean).forEach(s=>{let y;
  if(/authenticated|logged in|signed in/i.test(s)&&!/not\b/i.test(s)){ctx.screen='Home'}
  else if((y=s.match(/^(?:the\s+)?(.+?)\s+application\s+should\s+(?:open|be displayed|load|start)/i))){ctx.screen=cap(tidy(y[1]))}
  else if((y=s.match(/^(?:the\s+)?(.+?)\s+(page|screen|window|dialog|form|tab|panel|view|interface|program)\s+(?:should\s+(?:be\s+)?|is\s+|will\s+be\s+)?(?:displayed|shown|opened|open|appear|appears|loaded)/i))){ctx.screen=cap(tidy(y[1]).replace(/^(?:the|a)\s+/i,''))}
  else if((y=s.match(/^(?:the\s+)?(.+?)\s+(?:should\s+(?:be|show|display|equal|read)|is|shows|displays|equals)\s+["“']([^"”']+)["”']/i))){out.push({a:'Verify',screen:ctx.screen,el:{name:fieldName(y[1]),type:'label'},val:y[2]})}
  else if(/\b(refused|rejected|denied|not (?:created|added|allowed|accepted|found|available)|error|warning)\b/i.test(s)&&/message|refused|rejected|denied/i.test(s)){out.push({a:'Verify',screen:ctx.screen,el:{name:/sign-?in|access/i.test(s)?'Sign-in error message':'Error message',type:'label'},val:'is shown'})}
  else if((y=s.match(/^(?:the\s+)?(?:document |order |record )?status\s+(?:should\s+)?(?:be|is|changes to|updates to)\s+(\w[\w ]*)$/i))){out.push({a:'Verify',screen:ctx.screen,el:{name:`${ctx.entity||'Order'} status`,type:'label'},val:cap(y[1])})}});return out}
function convertManual(mcases){const ctx0={outs:[]};
  return mcases.map(mc=>{const ctx={...ctx0,outs:ctx0.outs,data:{...(mc.data||{})},screen:'Start page',searchField:null,refreshed:false,entity:null};const te=((mc.title||'').match(ENTITY)||[])[1];if(te)ctx.entity=cap(te.toLowerCase());
    /* “Search and Start” style fields named in any step become the search field for later “search for X” steps */
    mc.steps.forEach(s=>{const m=(s.action||'').match(/\b(?:in|into)\s+(?:the\s+)?([\w ]*search[\w ]*?)(?:\s+field|\s+box)?(?:[,.]|$)/i);if(m&&!ctx.searchField)ctx.searchField=fieldName(m[1])});
    const steps=mc.steps.map(ms=>{let act=tidy(ms.action).replace(/^step\s*\d+\s*[.):\-]?\s*/i,'');
      act=act.replace(/^(fetch|capture|get|read|retrieve|note|copy|check)\s+and\s+(record|note|save|store|capture|write down)\b/i,'$1');
      {const ap=act.match(/^(?:on|in|from|under|within)\s+(?:the\s+)?([^,]+?)\s*,\s*(.+)$/i);if(ap&&AREA_RX.test(ap[1])){ctx.section=cap(ap[1]);act=ap[2]}}
      let act2=AREA_RX.test((act.match(/^(?:in|on|into)\s+(?:the\s+)?([^,]+),/i)||[])[1]||'')?act:act.replace(/^(?:in|on|into)\s+(?:the\s+)?(.+?)(?:\s+(?:field|box|textbox|input|window|dialog))?\s*,?\s*(enter|type|key in|input)\s+(.+)$/i,(m,f,v,val)=>`${v} ${val} in the ${f} field`);
      /* “Enter the CO number and customer number 100018” → two entries */
      let clauses=act2!==act?[act2]:splitClauses(act);clauses=clauses.flatMap(cl=>{const m=cl.match(/^(enter|type|input)\s+(.+?)\s+and\s+(?!then)(.+)$/i);return m&&!/\b(?:in|into)\b/i.test(m[2])?[`${m[1]} ${m[2]}`,`${m[1]} ${m[3]}`]:[cl]});
      if(ms.data&&ms.data.trim()){/* a step-level Test Data cell: “Field = value” pairs or a single value */ms.data.split(/[;\n]|,\s+(?=\w[\w ]*\s*[:=])/).forEach(p=>{const kv=p.match(/^\s*([^:=]+?)\s*[:=]\s*(.+)$/);if(kv&&!SECRETKEY.test(kv[1]))ctx.data[cap(kv[1].trim())]=kv[2].trim()})}
      let ir=clauses.flatMap(cl=>clauseIR(cl,ctx,ms));
      if(ms.data&&!/[:=]/.test(ms.data)&&ir.length===1&&ir[0].a==='Enter'&&ir[0].col&&!ir[0].example)ir[0].example=ms.data.trim();
      ir=ir.concat(expectIR(ms.expected,ctx));
      {const seen=new Set();ir=ir.filter(x=>{const k=[x.a,(x.el||{}).name,x.val,x.col].join('|');if(seen.has(k))return false;seen.add(k);return true})}
      /* a password entered and “authenticated / logged in” expected: press Sign in if the next step doesn't */
      const pwI=ir.findIndex(x=>x.a==='Enter'&&(x.val==='${PASSWORD}'||/password/i.test((x.el||{}).name||'')));
      if(pwI>=0){const nx=mc.steps[mc.steps.indexOf(ms)+1];if(!nx||!/sign ?in|log ?in|login|submit|press enter|click (?:on )?(?:the )?(?:next|continue|ok)\b/i.test(nx.action))ir.splice(pwI+1,0,{a:'Click',screen:ir[pwI].screen,el:{name:'Sign in',type:'button'},opt:true})}
      return {...ms,action:tidy(ms.action).replace(/^step\s*\d+\s*[.):\-]?\s*/i,''),ir}});
    return {title:mc.title,entity:ctx.entity,steps,data:ctx.data,objective:mc.objective,pre:mc.pre}})}

/* ---------- into Author: one group per manual step, data table from the document's test data ---------- */
function materialize(w,converted,srcName){initAuthor(w);const A=w.author;let made=[];
  converted.forEach(mc=>{const signsIn=mc.steps.some(s=>s.ir.some(x=>x.val==='${PASSWORD}'||(x.a==='Navigate'&&/^(https?:|\$\{BASE_URL\})/.test(x.val||''))));const sl=!signsIn&&stdSignInLib(w);const groups=sl?[{id:'g'+uid(),name:'Sign in',desc:'Reusable sign-in',steps:[{id:uid(),a:'Library',lib:sl.id}]}]:[];const cols=new Map();
    mc.steps.forEach(ms=>{groups.push({id:'g'+uid(),name:`${ms.n}. ${ms.action.length>78?ms.action.slice(0,76)+'…':ms.action}`,desc:ms.expected?`Expected: ${ms.expected}`:'',manual:{action:ms.action,expected:ms.expected},
      steps:ms.ir.map(x=>{const st={id:uid(),a:x.a,val:x.val||'',col:x.col||null};if(x.el)st.el=mEl(w,x.screen||'Application',x.el,x.section).id;if(x.out)st.out=x.out;if(x.opt)st.optional=true;if(x.col&&!cols.has(x.col))cols.set(x.col,x.example||(mc.data||{})[x.col]||exampleFor(x.col)||'');return st})})});
    Object.entries(mc.data||{}).forEach(([k,v])=>{if(!cols.has(k)&&!/\$\{/.test(v))cols.set(k,v)});
    let tblId=null;if(cols.size){const t=newTable(w,`${mc.title.split(':').pop().trim()} data`,[...cols.keys()],`Manual tests: ${srcName}`);const pos={id:uid(),kind:'positive',v:Object.fromEntries([...cols].map(([k,v])=>[k,v||genVal(w,k,'positive',0)]))};t.rows=[pos,...t.rows.filter(r=>r.kind!=='positive')];tblId=t.id}
    const c={id:'C'+uid(),name:mc.title,folder:null,src:'import',importedFrom:srcName,groups,table:tblId,updated:now(),by:who(),assignee:me()&&me().id,objective:mc.objective||''};A.cases.push(c);made.push(c)});
  if(made[0])A.selected=made[0].id;log(w,`Converted ${made.length} manual test case${made.length>1?'s':''} from ${srcName}`);return made}

/* preview text for every step kind */
function irText(x){const n=x.el?x.el.name:'';const dv=()=>x.col?`<span class="dchip">{${esc(x.col)}}</span>`:`<span class="dlit">${esc(/\$\{PASSWORD\}/.test(x.val)?'${PASSWORD} (from the environment)':x.val)}</span>`;
  switch(x.a){case 'Navigate':return `Navigate to <b>${esc(x.val)}</b>`;case 'Click':return `Click <b>${esc(n)}</b>${x.opt?' <span class="faint xs">(if shown)</span>':''}`;case 'Press':return x.el?`Press <span class="dlit">${esc(x.val)}</span> in <b>${esc(n)}</b>`:`Press <span class="dlit">${esc(x.val)}</span> on the keyboard`;
  case 'Select':return `Select ${dv()} in <b>${esc(n)}</b>${x.example?` <span class="faint xs">e.g. ${esc(x.example)}</span>`:''}`;case 'Enter':return `Enter ${dv()} in <b>${esc(n)}</b>${x.example?` <span class="faint xs">= ${esc(x.example)}</span>`:''}`;
  case 'Verify':return /^(is|shows) /i.test(x.val)?`Verify <b>${esc(n)}</b> ${esc(x.val)}`:`Verify <b>${esc(n)}</b> shows <span class="dlit">${esc(x.val)}</span>`;case 'Extract':return `Save <b>${esc(n)}</b> as output <span class="ochip">{{${esc(x.out)}}}</span>`;case 'Wait':return `Wait ${esc(x.val)} seconds`;default:return `<i class="miss">Needs review:</i> ${esc(x.val)}`}}

/* ---------- recorder: clean capture (no junk clicks, no doubled clicks, passwords always kept as ${PASSWORD}) ---------- */
function capTarget(t,read){t=t||{};const J=JSON.stringify;const field=t.field||['textbox','searchbox','combobox','spinbutton'].includes(t.role);const stableId=t.id&&!/\d{3,}|^[a-f0-9-]{16,}$/i.test(t.id);
  let name=read?(t.label||t.name):(t.name||t.label);if(!name)name=t.placeholder||t.title||(field?'':t.text);if(t.inputType==='password')name=name||'Password';if(!name)name=field?'Field':'Element';
  let expr;
  if(read){expr=t.ctl?`page.locator(${J(`[data-dyn-controlname=${J(t.ctl)}]`)})`:t.label?`page.getByLabel(${J(t.label)}, { exact: true })`:stableId?`page.locator(${J('#'+t.id)})`:t.role&&t.name?`page.getByRole(${J(t.role)}, { name: ${J(t.name)} })`:`page.getByText(${J(t.text||t.name||'')})`}
  else{expr=t.role&&t.name&&t.name!=='Password'?`page.getByRole(${J(t.role)}, { name: ${J(t.name)} })`:t.ctl?`page.locator(${J(`[data-dyn-controlname=${J(t.ctl)}]`)})`:stableId?`page.locator(${J('#'+t.id)})`:t.nameAttr?`page.locator(${J(`[name=${J(t.nameAttr)}]`)})`:t.placeholder?`page.getByPlaceholder(${J(t.placeholder)})`:t.inputType==='password'?`page.locator("input[type=password]")`:`page.getByText(${J(t.text||t.name||'')})`}
  const type=read?'label':field?(t.role==='combobox'?'lookup':t.role==='spinbutton'?'number':'textbox'):t.role==='checkbox'?'checkbox':t.role==='tab'?'tab':'button';
  return {name:cap(String(name).replace(/\s+/g,' ').trim().slice(0,60)),type,role:t.role||undefined,expr,ctl:t.ctl}}
function sameTarget(a,b){a=a||{};b=b||{};return (a.name||'')===(b.name||'')&&(a.id||'')===(b.id||'')&&(a.ctl||'')===(b.ctl||'')&&(a.role||'')===(b.role||'')}
function cleanCaptured(items,lastIt){const out=[];let prev=lastIt||null;
  items.forEach(it=>{const t=it.target||{};if(it.action==='click'&&(t.junk||(!t.name&&!t.text&&!t.id)))return;
    if(it.action==='click'&&prev&&prev.action==='click'&&sameTarget(prev.target,t)&&(it.at||0)-(prev.at||0)<4000)return;/* a second click on the same thing: the app was slow; playback waits and re-clicks when needed */
    if(it.action==='fill'&&(t.inputType==='password'||it.secret)){it.secret=true;it.value='';t.name=t.name||'Password'}
    out.push(it);prev=it});return out}
function addCaptured(w,it){const m=st.modal;const last=m&&m.newSteps&&m.newSteps.length?m.newSteps[m.newSteps.length-1]:null;
  const ok=cleanCaptured([it],m&&m._lastIt);if(!ok.length)return;m._lastIt=it;
  if(it.action!=='click'&&isSecret(it,null)&&last&&last.a!=='Click'&&!last.secret){/* never merge a password into the field before it */const c=w.author.cases.find(x=>x.id===m.into);const e=capEl(w,{...it,target:{...it.target,name:(it.target&&it.target.name&&it.target.name!==last.text)?it.target.name:'Password'}},`${c.name} screens`);if(e.id===last.el)e.name='Password';m.newSteps.push({a:'Enter',el:e.id,value:'',secret:true,text:`Enter “••••••” in ${e.name}`});return}
  return addCapturedBase18(w,it)}
async function applyHuman(w,items){const m=st.modal;const rec=m&&m.recorded||[];const last=rec.length?rec[rec.length-1].it:null;return applyHumanBase18(w,cleanCaptured(items,last))}

/* ---------- settings: wait and verify every action (on by default) ---------- */
function settings(){const s=settingsBase18();if(s.verify===undefined)s.verify=true;return s}

function scrubSecrets(cases){let n=0;cases.forEach(c=>c.steps.forEach(s=>{s.action=(s.action||'').replace(/\b(password|passcode|pwd|pin)\b(?:\s*[:=]\s*|\s+(?=\S*[\d!@#$%^&*?]))(?!\$\{)(\S+)/i,(m,k)=>{n++;return `${k}: \${PASSWORD}`})}));
  cases.forEach(c=>{if(c.data)Object.keys(c.data).forEach(k=>{if(SECRETKEY.test(k)&&!/^\$\{/.test(c.data[k])){c.data[k]='${PASSWORD}';n++}})});return n}

/* ---------- risks from what the manual test actually does ---------- */
function manualFacts(D){const conv=convertManual(D.manual||[]);const ir=conv.flatMap(c=>c.steps.flatMap(s=>s.ir));const f={};
  const prog=ir.find(x=>x.a==='Enter'&&/search/i.test((x.el||{}).name||'')&&/^[A-Z]{2,4}\d{2,4}$/.test(x.example||''));const i=prog?ir.indexOf(prog):-1;
  const nxt=i>=0&&ir.slice(i+1).find(x=>x.a==='Click');f.program=prog?(nxt?`${nxt.el.name} (${prog.example})`:prog.example):null;
  const skip=/^(next|add|ok|save|close|refresh|sign in|yes|no|cancel|back|continue|submit|apply)$/i;
  if(!f.program){const c=ir.filter(x=>x.a==='Click'&&x.el&&!skip.test(x.el.name));f.program=c.length?c[c.length-1].el.name:null}
  f.created=ir.filter(x=>x.a==='Extract'&&/\b(number|no|id)\b/i.test(x.out||'')).map(x=>x.out);f.status=ir.filter(x=>(x.a==='Extract'||x.a==='Verify')&&/status/i.test((x.out||'')+' '+((x.el||{}).name||''))).map(x=>x.out||x.el.name);
  f.entity=(conv.find(c=>c.entity)||{}).entity||(f.created[0]?f.created[0].replace(/\s+(number|no|id)$/i,''):null);f.refresh=ir.some(x=>x.a==='Click'&&/refresh/i.test((x.el||{}).name||''));f.lines=ir.some(x=>/item|line/i.test((x.el||{}).name||'')&&x.a==='Enter');return f}
function rebuildRisks(w){rebuildRisksBase17(w);const D=w.dyn;if(!D||!D.manual||!D.manual.length)return;const f=manualFacts(D);const R=(w.risks||[]).slice();const add=r=>{if(!R.some(x=>x.kind===r.kind))R.push(r)};
  const nav=R.find(r=>r.kind==='navigation');if(nav&&f.program){nav.title=`Users can’t open ${f.program}`;nav.impactText=`Work stops because ${f.program} can’t be opened`}
  const E=f.entity||'Document';const e=E.toLowerCase();
  if(f.created.length)add({id:'D10',kind:'creation',title:`${E} isn’t created, or no ${f.created[0].toLowerCase()} is generated`,cat:'Operational',slots:[],f:{fin:5,comp:3,down:5,users:4,custom:3,complex:4,hist:3},changed:false,impactText:`Orders can’t be taken or fulfilled; revenue is delayed`,mit:[`Create a ${e} end to end every release`,`Check the ${f.created[0].toLowerCase()} is unique and searchable`]});
  if(f.status.length)add({id:'D11',kind:'status',title:`${E} status is wrong${f.refresh?' or not updated after refresh':''}`,cat:'Reporting',slots:[],f:{fin:4,comp:4,down:4,users:3,custom:3,complex:3,hist:3},changed:false,impactText:`People act on a wrong ${e} status; follow-on steps are blocked or duplicated`,mit:[`Compare the ${e} status before and after refresh`,`Reconcile status in the inquiry with the entry screen`]});
  if(f.lines)add({id:'D12',kind:'lines',title:`Wrong item or quantity on the ${e}`,cat:'Financial',slots:[],f:{fin:4,comp:3,down:4,users:3,custom:3,complex:3,hist:3},changed:false,impactText:'Wrong goods shipped or invoiced',mit:['Validate item and quantity on the order line']});
  w.risks=R.map(({mit,...r})=>r);R.forEach(r=>{if(r.mit&&!w.mit[r.id])w.mit[r.id]=r.mit.map((m,i)=>({id:r.id+'m'+i,text:m,by:'pAIlot',on:true,test:false}))})}

/* ---------- business tests: the documented test plus risk-driven variants built from its own steps ---------- */
function dynTests(w){const T=dynTestsBase(w);const D=w.dyn;const rs=risks(w);const K=k=>rs.find(r=>r.kind===k);const acc=K('access'),nav=K('navigation'),proc=K('process'),cre=K('creation'),sts=K('status'),lin=K('lines');const md=rs.find(r=>/master data/i.test(r.title));
  let n=T.length;const id=()=>'BT-'+String(++n).padStart(2,'0');
  T.forEach(t=>{if(!t.manual)return;const s=JSON.stringify(t.manual).toLowerCase();const link=r=>{if(r&&!t.risks.some(x=>x[0]===r.id))t.risks.push([r.id,'s'])};
    if(/password|sign ?in|user ?name|identit/.test(s))link(acc);if(/navigat|menu|search|ctrl|launch|open/.test(s))link(nav);link(cre);link(sts);link(lin);if(!t.risks.length)link(proc)});
  (D.manual||[]).forEach(mc=>{const conv=convertManual([mc])[0];const st=mc.steps.map(s=>[tidy(s.action).replace(/^step\s*\d+\s*[.):\-]?\s*/i,''),s.expected||'']);const base=mc.title.replace(/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*[:.\s-]+(?=[A-Z])/,'').replace(/^TC[-_ ]?\d+[:.\s-]*/i,'');
    const submitAfter=i=>{for(let j=i+1;j<Math.min(st.length,i+4);j++){if(/\b(click|press|select)\b.*\b(next|add|ok|save|sign ?in|log ?in|submit|enter|continue)\b|^press enter/i.test(st[j][0]))return j;if(/password/i.test(st[j][0]))return j;if(/^(enter|type|select)\b/i.test(st[j][0]))continue;break}return -1};
    const variant=(i,newAct,exp,type,title,risk,obj,out,data)=>{if(!risk)return;if(T.some(t=>t.title===title))return;const j=submitAfter(i);const steps=st.slice(0,i).concat([[newAct,j>i?'':exp]]).concat(j>i?st.slice(i+1,j+1).map(([a],k,arr)=>[a,k===arr.length-1?exp:'']):[]);T.push(mkT(id(),type,title,[[risk.id,'s']],steps,obj,out,data?{data}:undefined))};
    const swap=(a,from,to)=>from&&a.includes(from)?a.replace(from,to):a.replace(/[.\s]*$/,'')+` ${to}`;
    conv.steps.forEach((cs,i)=>cs.ir.forEach(x=>{const a=st[i][0];const col=(x.col||(x.el||{}).name||'');
      if(x.a==='Enter'&&x.val==='${PASSWORD}')variant(i,'Enter a wrong password.','Sign-in is refused with a clear message; no access is given.','Negative',`${base}: wrong password is refused`,acc,'Prove a wrong password is refused.','Sign-in is refused.');
      else if(x.a==='Enter'&&/user ?name|user ?id|login|email/i.test(col))variant(i,swap(a,x.example,'UNKNOWN_USER_01'),'Sign-in is refused with a clear message.','Negative',`${base}: unknown user is refused`,acc,'Prove an unknown user is refused.','Sign-in is refused.',['A user name that doesn’t exist']);
      else if(x.a==='Enter'&&/search/i.test((x.el||{}).name||'')&&/^[A-Z]{2,4}\d{2,4}$/.test(x.example||'')&&!T.some(t=>/program that doesn/.test(t.title)))variant(i,swap(a,x.example,'ZZZ999'),'Nothing is found; a clear message is shown.','Negative',`${base}: program code that doesn’t exist`,nav,'Prove an unknown program code is handled.','A clear message is shown.');
      else if(x.a==='Enter'&&/customer|vendor|supplier/i.test(col)&&!/reference|order|name/i.test(col))variant(i,swap(a,x.example,'999999'),'The customer is rejected with a message; no order is created.','Negative',`${base}: blocked or unknown ${col.toLowerCase()}`,md||cre,'Prove invalid or blocked master data can’t be used.','The order is not created.',[`A ${col.toLowerCase()} that is blocked or doesn’t exist`]);
      else if(x.a==='Enter'&&/item/i.test(col)&&!/quantity|qty/i.test(col))variant(i,swap(a,x.example,'99999999'),'The item is rejected with a message; no line is added.','Negative',`${base}: item that doesn’t exist`,lin||md,'Prove an unknown item can’t be ordered.','No line is added.',['An item number that doesn’t exist']);
      else if(x.a==='Enter'&&/quantity|qty/i.test(col)){variant(i,swap(a,x.example,'0'),'Quantity 0 is rejected with a message; no line is added.','Boundary',`${base}: quantity 0 is rejected`,lin,'Prove the quantity must be greater than zero.','No line is added.',['Quantity 0']);
        variant(i,swap(a,x.example,'-1'),'A negative quantity is rejected with a message.','Boundary',`${base}: negative quantity is rejected`,lin,'Prove a negative quantity is refused.','No line is added.',['Quantity -1'])}
      else if(x.a==='Verify'&&x.val==='is shown'&&acc&&st.some(([s])=>/password|user ?name/i.test(s))&&!T.some(t=>t.type==='Role-based')){const nm=x.el.name;T.push(mkT(id(),'Role-based',`${base}: user without access can’t see ${nm}`,[[acc.id,'s']],st.slice(0,i).map(([p,q])=>/user ?name/i.test(p)?[p.replace(/\b[A-Z][A-Z0-9_]{3,}\b/,'a user without '+nm+' access'),q]:[p,q]).concat([[a,`${nm} is not available to this user.`]]),'Prove access is limited to permitted users.','Only permitted users see it.',{data:[`A user without ${nm} access`]}))}}));
    /* status: read before and after refresh must agree with the latest state */
    const outs=conv.steps.flatMap(s=>s.ir.filter(x=>x.a==='Extract').map(x=>x.out));const so=outs.filter(o=>/status/i.test(o));
    if(sts&&so.length>1&&!T.some(t=>t.type==='Regression'&&/status/i.test(t.title)))T.push(mkT(id(),'Regression',`${base}: status shown after refresh is the latest status`,[[sts.id,'s']],st.concat([[`Compare {{${so[0]}}} and {{${so[so.length-1]}}}.`,'The refreshed status is the current status of the order; no stale value is shown.']]),'Prove the inquiry shows the current status after refresh.','Status is current after refresh.'))});
  T.forEach(t=>{const sl=new Set(t.slots||[]);t.risks.forEach(([rid])=>((rs.find(r=>r.id===rid)||{}).slots||[]).forEach(s=>sl.add(s)));t.slots=[...sl]});return T}

/* ---------- Knowledge Hub: connect from the applications and whatever the inputs show, not only the process field ---------- */
function packEvidence(w){const D=w.dyn||{};return [w.process||'',w.name||'',...(D.manual||[]).map(m=>m.title+' '+(m.objective||'')+' '+m.steps.map(s=>s.action).join(' ')),...(w.sources||[]).map(s=>s.name+' '+(s.text||'').slice(0,20000))].join(' \n ')}
function packFlows(w){const out=[];const ev=packEvidence(w);
  for(const a of (w.apps||[])){const P=packFor(a);if(!P)continue;let fs=P.flows.filter(f=>f.match.test(w.process||''));if(!fs.length)fs=P.flows.filter(f=>f.match.test(ev));
    /* steps that sign in and open programs also match the login and navigation flow */
    const nav=P.flows.find(f=>/login|navigat/i.test(f.name));if(nav&&!fs.includes(nav)&&/password|sign ?in|log ?in|navigation menu|search and start/i.test(ev))fs.push(nav);
    out.push({P,fs})}return out}
function packFlow(w){for(const {P,fs} of packFlows(w))if(fs.length)return {P,f:fs[0]};return null}
function applyPack(w){const D=dynInit(w);w.packIds=w.packIds||[];let n=0;const feed=[];
  packFlows(w).forEach(({P,fs})=>{
    fs.forEach(f=>{const key=P.id+':'+f.id;if(w.packIds.includes(key))return;w.packIds.push(key);
      if(!D.entity||/^(customer|vendor|item|record|order|program)$/i.test(D.entity))D.entity=f.entity;
      f.rules.forEach(rule=>{addSlot(w,{dim:'rules',topic:`${P.short} standard`,label:rule.length>62?rule.slice(0,60)+'…':rule,value:rule,prov:'standard',src:'KH'});D.rules.push({text:rule,src:'standard'});n++});
      if(D.statuses.length<2&&(f.statuses||[]).length>1){D.statuses=[...f.statuses];addSlot(w,{dim:'rules',topic:'Status lifecycle',label:`${f.entity} status lifecycle`,value:f.statuses.join(' → '),prov:'standard',src:'KH',critical:true});n++}
      if((f.steps||[]).length){addSlot(w,{dim:'process',topic:'Process flow',label:`${f.name} in ${P.short}`,value:f.steps.map(s=>s[0]).join(' → '),prov:'standard',src:'KH'});n++}
      f.rules.slice(0,5).forEach((rule,i)=>feed.push({id:`kh-${P.id}-${f.id}-${i}`,app:P.short,kind:`Standard rule · ${f.name}`,title:rule.length>70?rule.slice(0,68)+'…':rule,slot:null,value:rule}));
      log(w,`Knowledge Hub: applied ${P.short} standard knowledge for ${f.name}`)});
    /* always bring the application's known risks and testing notes */
    if(!w.packIds.includes(P.id)){w.packIds.push(P.id);(P.risks||[]).slice(0,4).forEach((r,i)=>feed.push({id:`kh-${P.id}-r${i}`,app:P.short,kind:'Known risk',title:r.length>70?r.slice(0,68)+'…':r,slot:null,value:r}));(P.testing||[]).slice(0,2).forEach((r,i)=>feed.push({id:`kh-${P.id}-t${i}`,app:P.short,kind:'Testing note',title:r.length>70?r.slice(0,68)+'…':r,slot:null,value:r}))}});
  if(feed.length){w.hubFeed=(w.hubFeed||[]).concat(feed.filter(f=>!(w.hubFeed||[]).some(x=>x.id===f.id)))}
  w.packApplied=true;return n}

/* ---------- standard reusable sign-in per application (skipped automatically when already signed in) ---------- */
const SIGNIN_PROFILES={
 microsoft:{apps:/d365|dynamics|dataverse|power/i,steps:[['Enter','Email','textbox','${USER}'],['Click','Next','button',null,true],['Enter','Password','textbox','${PASSWORD}'],['Click','Sign in','button'],['Click','Yes','button',null,true]]},
 sap:{apps:/sap|s\/4|hana|ecc/i,steps:[['Enter','User','textbox','${USER}'],['Enter','Password','textbox','${PASSWORD}'],['Click','Log On','button']]},
 sf:{apps:/salesforce|^sf$/i,steps:[['Enter','Username','textbox','${USER}'],['Enter','Password','textbox','${PASSWORD}'],['Click','Log In','button']]},
 oracle:{apps:/oracle/i,steps:[['Enter','User ID','textbox','${USER}'],['Enter','Password','textbox','${PASSWORD}'],['Click','Sign In','button']]},
 infor:{apps:/m3|syteline|infor/i,steps:[['Click','Cloud Identities','button',null,true],['Enter','Username','textbox','${USER}'],['Enter','Password','textbox','${PASSWORD}'],['Click','Sign in','button']]},
 generic:{apps:/./,steps:[['Enter','Username','textbox','${USER}'],['Enter','Password','textbox','${PASSWORD}'],['Click','Sign in','button']]}};
function stdSignInLib(w){const A=w.author;let L=A.libs.find(l=>l.signin||l.id==='L1');if(L)return L;const app=(w.apps||[])[0]||'';const P=packFor(app);const short=P?P.short:(APPLIST.find(a=>a.id===app)||{}).name||'the application';
  const prof=Object.values(SIGNIN_PROFILES).find(p=>p.apps.test(app)||p.apps.test(short));const scr=`${short} sign in`;
  const steps=[{id:uid(),a:'Navigate',val:'${BASE_URL}'}].concat(prof.steps.map(([a,name,type,val,opt])=>({id:uid(),a,el:mEl(w,scr,{name,type}).id,val:val||'',optional:true})));
  L={id:'L'+uid(),signin:true,name:`Sign in to ${short}`,groups:[{id:'g'+uid(),name:'Sign in',desc:'Standard sign-in for '+short+'. Each step is skipped when you are already signed in. Set the user and password in the environment.',steps}]};A.libs.push(L);log(w,`Added reusable “${L.name}”`);return L}

/* Publish: approved tests go to Author (no Playwright / Selenium / Robot Framework script export) */
function autoCard(w,u,ap){const autoable=ap.filter(t=>t.d.auto&&t.d.auto[0]!=='Low').length;
  return `<section class="panel autop"><div class="row">${ico('code',26)}<h2>Automated tests</h2></div><p class="faint sm">${ap.length} approved tests, ${autoable} rated ready for automation. They become executable test cases in Author, where you record and run them.</p>
   <div class="row"><button class="btn pri" data-act="auto-send">${ico('send',16)} Send to Author</button></div></section>`}

/* ---------- D365-style wording: (e.g., value), page areas, “select a valid X”, “+ New”, field lists ---------- */
const AREA_RX=/\b(fasttab|action pane|tab|section|grid|lines?|pane|header|dialog|ribbon|menu|toolbar|workspace|panel|form)\b/i;
const FIELDISH18=/\b(number|no|account|id|code|date|quantity|qty|name|type|site|warehouse|currency|customer|vendor|supplier|item|amount|price|unit|group|reference|description|terms|mode|location|status|dimension|category|address|email|phone|order type|delivery)\b/i;
function egOf(s){let eg=null;const t=s.replace(/\s*\((?:e\.?\s?g\.?|eg|for example|example|such as|like|sample)[,:.]?\s*([^)]+)\)/i,(m,v)=>{eg=v.trim().replace(/^["“']|["”']$/g,'');return ''});return {t:t.replace(/\s+([,.])/g,'$1').trim(),eg}}
const clauseIRBase18=clauseIR;
function clauseIR(c0,ctx,step){let {t:c,eg}=egOf(c0);c=c.replace(/[.;\s]+$/,'');
  /* a page area in front: remember it as the section, act on the rest */
  const ar=c.match(/^(?:on|in|from|under|within)\s+(?:the\s+)?([^,]+?)\s*,\s*(.+)$/i);
  if(ar&&(AREA_RX.test(ar[1])||!/^(?:enter|type|key in|input)\b/i.test(ar[2]))){ctx.section=cap(ar[1].replace(/\s+(fasttab|tab|section)$/i,' $1'));c=ar[2]}
  /* “Click + New on the Action Pane” */
  c=c.replace(/\s+(?:on|in|from)\s+(?:the\s+)?(action pane|ribbon|toolbar|menu bar|command bar)$/i,'');
  c=c.replace(/^((?:click|tap|press|select|choose)\s+(?:on\s+)?(?:the\s+)?)[+•▸›>]\s*/i,'$1');
  let x;
  /* select/choose a field value (lookups): “Select a valid Customer account (e.g., US-001)”, “select an Item number” */
  if((x=c.match(/^(?:select|choose|pick)\s+(?:(?:a|an|the)\s+)?(?:(?:valid|new|existing|required|different)\s+)?(.+)$/i))&&!/\s+(?:from|in)\s+/i.test(x[1])&&(eg||(/^(?:a|an)\s/i.test(c.replace(/^\w+\s+/,''))&&FIELDISH18.test(x[1]))||(/\bvalid\b/i.test(c)))){
    const f=fieldName(x[1]);const hit=eg?Object.entries(ctx.data||{}).find(([k,v])=>v===eg):null;return [{a:'Select',screen:ctx.screen,section:ctx.section,el:{name:f,type:'lookup'},col:hit?hit[0]:f,example:eg||(ctx.data||{})[f]||''}]}
  /* “Enter Quantity (e.g., 5), Site and Warehouse” → one entry per field */
  if((x=c.match(/^(?:enter|type|input|fill in|provide|specify|populate)\s+(?:the\s+)?(.+)$/i))){const body=x[1];
    if(/,|\s+and\s+/.test(body)&&!/\s(?:in|into|as|with|to)\s/i.test(body)&&!/[:=]/.test(body)&&!/\d/.test(body)){const fs=body.split(/\s*,\s*|\s+and\s+/).map(s=>s.trim()).filter(Boolean);if(fs.length>1&&fs.every(f=>f.split(' ').length<=4))return fs.map((f,i)=>({...enterIR(f,i===0&&eg?eg:'',ctx,c),section:ctx.section}))}
    if(eg&&!/\s(?:in|into|as|with|to)\s|[:=]/i.test(body)){return [{...enterIR(body,eg,ctx,c),section:ctx.section}]}}
  const out=clauseIRBase18(c,ctx,step).map(i=>({...i,section:i.section||ctx.section}));
  if(eg)out.forEach(i=>{if(['Enter','Select'].includes(i.a)&&i.col&&!i.example)i.example=eg});return out}
