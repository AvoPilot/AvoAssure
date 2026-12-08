import re,base64,os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
uri='data:image/svg+xml;base64,'+base64.b64encode(open(os.path.join(ROOT,'avo','static','avo-assure-logo.svg'),'rb').read()).decode()
s=open(os.path.join(ROOT,'b/pailot.html')).read()
# header logo
s=re.sub(r'<a class="logo" href="#" data-act="nav-plan" aria-label="pAIlot home">[\s\S]*?</a>',f'<a class="logo" href="#" data-act="nav-plan" aria-label="Avo Assure home"><img class="brandlogo" src="{uri}" alt="Avo Assure"></a>',s,1)
# login logo
s=s.replace("""<div class="lg-logo">${MARK_SVG.replace('<svg','<svg class="lg-mark"')}<span>p<b>AI</b>lot</span></div>""",f'<div class="lg-logo"><span class="lg-chip"><img src="{uri}" alt="Avo Assure"></span></div>')
s=s.replace('</style>\n</head>','/* Avo Assure branding */\n.top .logo .brandlogo{height:38px;width:auto;display:block}\n.lg-chip{display:inline-flex;background:#fff;border-radius:14px;padding:8px 14px;box-shadow:0 8px 24px rgba(0,0,0,.25)}.lg-chip img{height:56px;width:auto;display:block}\n.hero-mark svg{width:70%;height:70%}\n</style>\n</head>',1)
s=s.replace('<title>pAIlot – Plan</title>',f'<title>Avo Assure</title>\n<link rel="icon" type="image/svg+xml" href="{uri}">')
s=s.replace("const KEY='pailot-v6'","const KEY='avo-assure-v1'").replace("L.pw==='pailot'","L.pw==='avoassure'").replace('Password: pailot','Password: avoassure')
s=re.sub(r"pailot\.(testcases|business-tests|dataset)",r"avoassure.\1",s).replace("pailot-live","avo-assure-live").replace("pailot-tests.json","avo-assure-tests.json").replace("pailot_audit_","avo-assure_audit_")
s=s.replace('p<b>AI</b>lot','Avo Assure').replace('pAIlot','Avo Assure')
s=re.sub(r'const MARK_SVG=`<svg[\s\S]*?</svg>`',lambda m:f'const MARK_SVG=`<img class="avo-mark" src="{uri}" alt="Avo Assure">`',s,count=1)
s=s.replace('.hero-mark svg{width:70%;height:70%}','.hero-mark svg{width:70%;height:70%}.avo-mark{height:64px;width:auto;display:block}.hero-mark:has(.avo-mark){width:auto;height:auto;background:none;box-shadow:none;padding:0}')
open(os.path.join(ROOT,'avo/avo-assure.html'),'w').write(s)
print('left:',len(re.findall('pAIlot|pailot',s)),re.findall('.{30}pailot.{20}',s)[:5])
