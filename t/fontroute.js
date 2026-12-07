const F='/home/claude/fonts/node_modules/@fontsource/';
module.exports=async p=>{
 const css=[['IBM Plex Sans','ibm-plex-sans',[400,500,600,700]],['IBM Plex Mono','ibm-plex-mono',[400,500]]].map(([fam,d,ws])=>ws.map(w=>`@font-face{font-family:'${fam}';font-style:normal;font-weight:${w};font-display:block;src:url(https://fontlocal.test/${d}/${w}.woff2) format('woff2')}`).join('\n')).join('\n');
 await p.route(/fonts\.googleapis/,r=>r.fulfill({body:css,contentType:'text/css'}));
 await p.route(/fontlocal\.test/,r=>{const m=r.request().url().match(/fontlocal\.test\/([\w-]+)\/(\d+)/);r.fulfill({path:`${F}${m[1]}/files/${m[1]}-latin-${m[2]}-normal.woff2`,contentType:'font/woff2'})});};
