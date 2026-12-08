/* ====== ext21: SAP Cloud ALM in Plan > Add knowledge > Work items ====== */
WT.calm={name:'SAP Cloud ALM',badge:'ALM',color:'B9500B',
  fields:[['url','Cloud ALM URL','https://<tenant>.<region>.alm.cloud.sap'],['auth','Token URL (uaa.url in the service key)','https://<tenant>.authentication.<region>.hana.ondemand.com'],['user','Client ID (clientid)',''],['token','Client secret (clientsecret)','',1],['project','Cloud ALM project','Project name, as shown in Projects and Setup']],
  help:'Use a service key of the SAP Cloud ALM API service (plan “standard”) with read access to test cases, test plans and projects.',
  pubNa:'Publishing to SAP Cloud ALM isn’t available yet. Use the Word document, Send to Author, or another tool.'};
function workPanel(w,u){let h=workPanelBase21(w,u);const c=wiConn.calm;
  if(u.wtool==='calm'&&c&&c.ok){const plans=c.items.filter(i=>i.kind==='Test plan').length;const tcs=c.items.length-plans;
    const msg=`<div class="calmok" role="status">${ico('check',18)}<div><b>Successfully connected to SAP Cloud ALM</b><span>${esc(c.name||c.project)}${c.tenant?` · tenant ${esc(c.tenant)}`:''} · ${plans?`${plans} test plan${plans===1?'':'s'}`:`${tcs} test case${tcs===1?'':'s'}`} found</span></div></div>
     <p class="faint sm calmhint">${plans?'Choose the test plan to import, then click <b>Import selected</b>. Its test cases, activities and actions are added to your knowledge, and Build understanding reads them as before.':c.items.length?'This key can’t read test plans (the Test Plans API isn’t enabled for it), so its manual test cases are listed instead. Choose the ones to import.':'No test plans were found in this project.'}</p>`;
    h=h.replace('<div class="wconn">',msg+'<div class="wconn">')}
  return h}
