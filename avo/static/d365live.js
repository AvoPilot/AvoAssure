/* Avo Assure: live Dynamics 365 discovery and Microsoft release notes.
   Runs inside the live recorder on your PC, so it reaches sandboxes inside your network.
   The client secret arrives with each request, is used for one token call and is never stored or logged. */
'use strict';
const trim = u => String(u || '').trim().replace(/\/+$/, '');
const AUTHORITY = () => trim(process.env.AVO_D365_AUTHORITY || 'https://login.microsoftonline.com');
const NOTE_HOSTS = () => (process.env.AVO_D365_NOTES_HOSTS || 'learn.microsoft.com').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

async function http(url, opts, what) {
  let r; try { r = await fetch(url, opts); } catch (e) { throw new Error(`Couldn’t reach ${what}: ${e.cause && e.cause.code ? e.cause.code : e.message}. Check the URL, your network or proxy.`); }
  const text = await r.text(); let body = null; try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
  return { status: r.status, ok: r.ok, body };
}
async function token(b) {
  if (!b.tenant || !b.clientId || !b.secret) throw new Error('Enter the tenant ID, client ID and client secret of the app registration.');
  const form = new URLSearchParams({ client_id: b.clientId, client_secret: b.secret, grant_type: 'client_credentials', scope: trim(b.url) + '/.default' });
  const r = await http(`${AUTHORITY()}/${encodeURIComponent(b.tenant)}/oauth2/v2.0/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form }, 'Microsoft Entra ID');
  if (!r.ok || !r.body || !r.body.access_token) {
    const d = (r.body && (r.body.error_description || r.body.error)) || `status ${r.status}`;
    throw new Error(/AADSTS7000215|invalid_client/i.test(d) ? 'Microsoft Entra ID refused the client secret. Check the secret value (not the secret ID) and that it hasn’t expired.' : /AADSTS700016|unauthorized_client/i.test(d) ? 'Microsoft Entra ID doesn’t know this client ID in that tenant.' : /AADSTS90002|tenant/i.test(d) ? 'Microsoft Entra ID doesn’t recognise the tenant ID.' : 'Sign-in to Microsoft Entra ID failed: ' + String(d).split('\n')[0].slice(0, 200));
  }
  return r.body.access_token;
}
/* what discovery reads; field names are tried first, then the entity is read without $select */
const READS = [
  { key: 'legalEntities', entity: 'LegalEntities', select: 'LegalEntityId,Name', company: false },
  { key: 'customers', entity: 'CustomersV3', select: 'CustomerAccount,CustomerGroupId,dataAreaId', top: 20 },
  { key: 'vendors', entity: 'VendorsV2', select: 'VendorAccountNumber,VendorGroupId,dataAreaId', top: 20 },
  { key: 'items', entity: 'ReleasedProductsV2', select: 'ItemNumber,dataAreaId', top: 20 },
  { key: 'warehouses', entity: 'Warehouses', select: 'WarehouseId,dataAreaId', top: 50 },
  { key: 'onhand', entity: 'InventWarehouseOnHandV2', select: '', top: 200 }];
const pick = (row, re) => { const k = Object.keys(row || {}).find(k => re.test(k)); return k ? row[k] : undefined; };
const truthy = v => /^(true|1|yes|on|enabled?)$/i.test(String(v == null ? '' : v).trim());
const CONFIG = [
  { key: 'features', entities: ['FeatureManagementStates', 'FeatureManagementFeatures'], company: false, top: 2000,
    norm: (rows, entity) => { const on = [], off = []; rows.forEach(x => { const n = pick(x, /^(Name|FeatureName|Label|Title)$/i); if (!n) return; (truthy(pick(x, /^(IsEnabled|Enabled|EnableState|State|IsOn)$/i)) ? on : off).push(String(n)); }); return { read: entity, on: [...new Set(on)].sort(), off: [...new Set(off)].sort() }; } },
  { key: 'workflows', entities: ['WorkflowConfigurations', 'Workflows'], top: 500,
    norm: (rows, entity) => ({ read: entity, list: rows.map(x => ({ name: String(pick(x, /^(Name|WorkflowName|Description)$/i) || ''), type: String(pick(x, /Template|Type/i) || ''), active: truthy(pick(x, /^(IsActive|Active|Enabled|IsEnabled)$/i)) })).filter(x => x.name).slice(0, 50) }) },
  { key: 'numberSequences', entities: ['NumberSequenceReferences', 'NumberSequenceReferencesV2'], top: 2000,
    norm: (rows, entity) => { const miss = []; let ok = 0; rows.forEach(x => { const ref = pick(x, /^(Reference|ReferenceLabel|DataTypeLabel|DataType|Label)$/i); const code = pick(x, /NumberSequenceCode|SequenceCode|^Code$/i); if (code) ok++; else if (ref) miss.push(String(ref)); }); return { read: entity, ok, missing: [...new Set(miss)].sort().slice(0, 50) }; } }];
/* test data: one business object at a time, normalised and returned for checks in the browser (never stored here) */
const holdOf = v => { const s = String(v == null ? '' : v).trim(); return /^(|no|never|none|0|false)$/i.test(s) ? '' : s; };
const OBJECTS = {
  cust: { entity: 'CustomersV3', select: 'CustomerAccount,OrganizationName,CustomerGroupId,SalesCurrencyCode,OnHoldStatus,dataAreaId', norm: x => ({ id: pick(x, /^CustomerAccount$/i), name: pick(x, /OrganizationName|^Name$|CustomerName/i), group: pick(x, /^CustomerGroupId$|CustomerGroup/i), currency: pick(x, /SalesCurrencyCode|^CurrencyCode$/i), hold: holdOf(pick(x, /OnHoldStatus|^Blocked$/i)), le: pick(x, /^dataAreaId$/i) }) },
  vend: { entity: 'VendorsV2', select: 'VendorAccountNumber,VendorOrganizationName,VendorGroupId,CurrencyCode,OnHoldStatus,dataAreaId', norm: x => ({ id: pick(x, /^VendorAccountNumber$|^VendorAccount$/i), name: pick(x, /VendorOrganizationName|VendorName|^Name$/i), group: pick(x, /VendorGroup/i), currency: pick(x, /^CurrencyCode$/i), hold: holdOf(pick(x, /OnHoldStatus|^Blocked$/i)), le: pick(x, /^dataAreaId$/i) }) },
  item: { entity: 'ReleasedProductsV2', select: 'ItemNumber,ProductName,SearchName,dataAreaId', norm: x => ({ id: pick(x, /^ItemNumber$/i), name: pick(x, /ProductName|SearchName|^Name$/i), le: pick(x, /^dataAreaId$/i) }) },
  so: { entity: 'SalesOrderHeadersV2', select: 'SalesOrderNumber,OrderingCustomerAccountNumber,SalesOrderStatus,CurrencyCode,dataAreaId', norm: x => ({ id: pick(x, /^SalesOrderNumber$/i), customer: pick(x, /OrderingCustomerAccountNumber|InvoiceCustomerAccountNumber|^CustomerAccount$/i), status: pick(x, /SalesOrderStatus|^Status$/i), le: pick(x, /^dataAreaId$/i) }) } };
async function readEntity(url, H, entity, select, top, le) {
  const qs = p => { const a = ['cross-company=true']; if (p && select) a.push('$select=' + select); if (le) a.push(`$filter=dataAreaId eq '${le.replace(/'/g, "''")}'`); a.push('$top=' + top); return a.join('&'); };
  let r = await http(`${url}/data/${entity}?${qs(true)}`, { headers: H }, 'Dynamics 365');
  if (r.status === 400 && select) r = await http(`${url}/data/${entity}?${qs(false)}`, { headers: H }, 'Dynamics 365');
  if (r.status === 401 || r.status === 403) throw new Error(`Dynamics 365 refused to read ${entity} (${r.status}). Give the app registration read access to it.`);
  if (!r.ok) throw new Error(`Dynamics 365 returned ${r.status} for ${entity}.`);
  return (r.body && r.body.value) || [];
}
async function data(b) {
  const url = trim(b.url); if (!(process.env.AVO_TEST ? /^https?:\/\/.+/i : /^https:\/\/.+/i).test(url)) throw new Error('Enter the environment URL, starting with https://');
  const o = OBJECTS[b.object]; if (!o) throw new Error('Unknown business object.');
  const le = String(b.le || '').trim().toLowerCase(); const tok = await token(b); const H = { Authorization: 'Bearer ' + tok, Accept: 'application/json', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0' };
  const rows = (await readEntity(url, H, o.entity, o.select, 200, le)).map(o.norm).filter(x => x.id).map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v == null ? '' : String(v)])));
  let entity = o.entity;
  if (b.object === 'item') {
    entity += ' + InventWarehouseOnHandV2';
    let on = [], wh = []; try { on = await readEntity(url, H, 'InventWarehouseOnHandV2', '', 1000, le); } catch (e) { } try { wh = await readEntity(url, H, 'Warehouses', 'WarehouseId,OperationalSiteId,dataAreaId', 500, le); } catch (e) { }
    const site = {}; wh.forEach(x => { const w = pick(x, /^WarehouseId$/i); if (w) site[w] = pick(x, /OperationalSiteId|SiteId/i) || ''; });
    const best = {}; on.forEach(x => { const it = pick(x, /^ItemNumber$|ItemId/i), w = pick(x, /Warehouse/i), q = Number(pick(x, /Available.*OnHand|OnHand.*Quantity|AvailPhysical|PhysicalInventory/i)); if (it && w && q > 0 && (!best[it] || q > best[it].q)) best[it] = { w: String(w), q }; });
    rows.forEach(r => { const s = best[r.id]; r.warehouse = s ? s.w : ''; r.site = s ? String(site[s.w] || '') : ''; });
  }
  return { ok: true, object: b.object, entity, rows, at: new Date().toISOString() };
}
async function discover(b) {
  const url = trim(b.url); if (!(process.env.AVO_TEST ? /^https?:\/\/.+/i : /^https:\/\/.+/i).test(url)) throw new Error('Enter the environment URL, starting with https://');
  const le = String(b.le || '').trim().toLowerCase();
  const tok = await token(b); const H = { Authorization: 'Bearer ' + tok, Accept: 'application/json', 'OData-MaxVersion': '4.0', 'OData-Version': '4.0' };
  const read = []; const raw = {};
  for (const q of READS) {
    const qs = p => { const a = ['cross-company=true']; if (p && q.select) a.push('$select=' + q.select); if (q.company !== false && le) a.push(`$filter=dataAreaId eq '${le.replace(/'/g, "''")}'`); if (q.top) a.push('$top=' + q.top); return a.join('&'); };
    let r = await http(`${url}/data/${q.entity}?${qs(true)}`, { headers: H }, 'Dynamics 365');
    if (r.status === 400 && q.select) r = await http(`${url}/data/${q.entity}?${qs(false)}`, { headers: H }, 'Dynamics 365');
    if (r.status === 401 || r.status === 403) { if (q.key === 'legalEntities') throw new Error('Dynamics 365 refused the app (' + r.status + '). Add the app registration under System administration › Setup › Microsoft Entra ID applications, mapped to a user with read access.'); read.push({ key: q.key, entity: q.entity, status: 'denied', count: 0 }); continue; }
    if (r.status === 404) { read.push({ key: q.key, entity: q.entity, status: 'not available', count: 0 }); continue; }
    if (!r.ok) { read.push({ key: q.key, entity: q.entity, status: 'error ' + r.status, count: 0 }); continue; }
    const rows = (r.body && r.body.value) || []; raw[q.key] = rows; read.push({ key: q.key, entity: q.entity, status: 'read', count: rows.length });
  }
  /* live configuration: entity names differ between versions, so each is tried in order and what
     answered is reported; anything not readable is left for a person to confirm */
  const config = {};
  for (const c of CONFIG) {
    let got = null;
    for (const entity of c.entities) {
      const a = ['cross-company=true']; if (c.company !== false && le) a.push(`$filter=dataAreaId eq '${le.replace(/'/g, "''")}'`); a.push('$top=' + c.top);
      const r = await http(`${url}/data/${entity}?${a.join('&')}`, { headers: H }, 'Dynamics 365');
      if (r.ok) { got = { entity, rows: (r.body && r.body.value) || [] }; break; }
    }
    if (!got) { read.push({ key: c.key, entity: c.entities.join(' / '), status: 'not available', count: 0 }); config[c.key] = { read: null }; continue; }
    read.push({ key: c.key, entity: got.entity, status: 'read', count: got.rows.length }); config[c.key] = c.norm(got.rows, got.entity);
  }
  const ids = (rows, re) => [...new Set((rows || []).map(x => pick(x, re)).filter(Boolean).map(String))].sort();
  const stock = {};
  (raw.onhand || []).forEach(x => { const it = pick(x, /^ItemNumber$|ItemId/i), wh = pick(x, /Warehouse/i), q = Number(pick(x, /Available.*OnHand|OnHand.*Quantity|AvailPhysical|PhysicalInventory/i)); if (it && wh && !isNaN(q)) { stock[it] = stock[it] || {}; stock[it][wh] = (stock[it][wh] || 0) + q; } });
  return {
    ok: true, read, at: new Date().toISOString(),
    data: { legalEntities: ids(raw.legalEntities, /^LegalEntityId$|DataArea/i), customers: ids(raw.customers, /^CustomerAccount$/i), vendors: ids(raw.vendors, /^VendorAccountNumber$|^VendorAccount$/i), items: ids(raw.items, /^ItemNumber$/i), warehouses: ids(raw.warehouses, /^WarehouseId$/i), stock, config }
  };
}
/* release notes: tables (one item per row) and bullet lists from a Microsoft Learn page */
const ent = s => String(s || '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&');
const txt = h => ent(String(h || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
function parseNotes(html) {
  const main = (html.match(/<main[\s\S]*?<\/main>/i) || [html])[0]; const items = [];
  const tables = main.match(/<table[\s\S]*?<\/table>/gi) || [];
  tables.forEach(t => { const rows = t.match(/<tr[\s\S]*?<\/tr>/gi) || []; let head = null;
    rows.forEach(r => { const cells = (r.match(/<t[hd][\s\S]*?<\/t[hd]>/gi) || []).map(txt); if (!cells.length) return; if (/<th/i.test(r) && !head) { head = cells.map(c => c.toLowerCase()); return; }
      const col = re => { const i = head ? head.findIndex(h => re.test(h)) : -1; return i >= 0 ? cells[i] : ''; };
      const title = col(/feature|name|title|change/) || cells[1] || cells[0]; const module = col(/module|area|application/) || (head ? '' : cells[0]); const detail = col(/description|detail|more information|summary/) || '';
      if (title && title.length > 3) items.push({ module, title, detail }); }); });
  if (!items.length) { const lis = main.match(/<li[\s\S]*?<\/li>/gi) || []; lis.map(txt).filter(x => x.length > 20 && x.length < 400).forEach(x => items.push({ module: '', title: x, detail: '' })); }
  const title = txt((html.match(/<h1[\s\S]*?<\/h1>/i) || [''])[0]) || txt((html.match(/<title[\s\S]*?<\/title>/i) || [''])[0]);
  return { title, items: items.slice(0, 400) };
}
async function notes(b) {
  let u; try { u = new URL(String(b.url || '').trim()); } catch (e) { throw new Error('Enter the full address of the release notes page.'); }
  if (u.protocol !== 'https:' && !process.env.AVO_D365_NOTES_HOSTS) throw new Error('Use an https:// address.');
  if (!NOTE_HOSTS().includes(u.hostname.toLowerCase())) throw new Error('Only Microsoft Learn pages (learn.microsoft.com) can be fetched. For anything else, paste the notes instead.');
  const r = await http(u.toString(), { headers: { Accept: 'text/html' } }, u.hostname);
  if (!r.ok) throw new Error(`${u.hostname} returned ${r.status} for that page.`);
  const p = parseNotes(typeof r.body === 'string' ? r.body : '');
  if (!p.items.length) throw new Error('No release items were found on that page. Paste the notes instead.');
  return { ok: true, url: u.toString(), title: p.title, items: p.items, at: new Date().toISOString() };
}
/* Bring your own LLM: the browser holds the key in memory and sends it per call; nothing is stored here.
   Only the user's request text goes to the model; the answer is a small JSON intent, never data. */
const LLM_SYSTEM = 'You turn a request for Dynamics 365 test data into JSON. Reply with JSON only: {"verb":"add"|"check"|"replace","kind":"cust"|"vend"|"item"|"so","n":number,"neg":boolean,"grp":string,"cur":string}. cust = customers or buyers, vend = vendors or suppliers, item = products or items, so = sales orders. neg is true for blocked or on-hold records. If the request is not about test data, reply {"kind":null}.';
async function llmChat(b, system, user, maxTokens) {
  const p = b.provider, model = String(b.model || '').trim(), key = String(b.key || ''); if (!model || !key) throw new Error('Enter the model and the API key.');
  const ep = trim(b.endpoint || ''); const base = process.env.AVO_LLM_BASE ? trim(process.env.AVO_LLM_BASE) : '';
  const okUrl = u => (process.env.AVO_TEST ? /^https?:\/\/.+/i : /^https:\/\/.+/i).test(u);
  let url, headers = { 'Content-Type': 'application/json' }, body;
  if (p === 'anthropic') { url = (base || ep || 'https://api.anthropic.com') + '/v1/messages'; headers['x-api-key'] = key; headers['anthropic-version'] = '2023-06-01'; body = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }; }
  else if (p === 'azure') { if (!ep && !base) throw new Error('Enter the Azure OpenAI endpoint.'); url = `${base || ep}/openai/deployments/${encodeURIComponent(model)}/chat/completions?api-version=2024-06-01`; headers['api-key'] = key; body = { max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }; }
  else { url = (base || ep || 'https://api.openai.com/v1') + '/chat/completions'; headers.Authorization = 'Bearer ' + key; body = { model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }; }
  if (!okUrl(url)) throw new Error('The model endpoint must start with https://');
  const t0 = Date.now(); const r = await http(url, { method: 'POST', headers, body: JSON.stringify(body) }, 'the model');
  if (r.status === 401 || r.status === 403) throw new Error(`The model refused the key (${r.status}).`); if (!r.ok) throw new Error(`The model returned ${r.status}${r.body && r.body.error ? ': ' + (r.body.error.message || r.body.error) : ''}.`);
  const B = r.body || {}; const text = p === 'anthropic' ? ((B.content || []).map(c => c.text || '').join('')) : (((B.choices || [])[0] || {}).message || {}).content || '';
  return { text: String(text), ms: Date.now() - t0, model: B.model || model };
}
async function llm(path, b) {
  if (path === '/llm/test') { const r = await llmChat(b, 'Reply with the single word OK.', 'Connection test', 5); return { ok: true, model: r.model, ms: r.ms }; }
  const text = String(b.text || '').slice(0, 500); const r = await llmChat(b, LLM_SYSTEM, text, 120); const m = r.text.match(/\{[\s\S]*\}/); let j = null; try { j = m ? JSON.parse(m[0]) : null; } catch (e) { }
  if (!j || !['cust', 'vend', 'item', 'so'].includes(j.kind)) return { ok: true, intent: null };
  const n = Math.max(1, Math.min(20, parseInt(j.n, 10) || 1));
  return { ok: true, intent: { verb: ['add', 'check', 'replace'].includes(j.verb) ? j.verb : 'add', kind: j.kind, n, neg: !!j.neg, grp: String(j.grp || '').slice(0, 20).toUpperCase(), cur: String(j.cur || '').slice(0, 3).toUpperCase() } };
}
async function handleD365(path, body) {
  try { if (path === '/d365/discover') return await discover(body || {}); if (path === '/d365/notes') return await notes(body || {}); if (path === '/d365/data') return await data(body || {}); if (path === '/llm/test' || path === '/llm/intent') return await llm(path, body || {}); return { ok: false, reason: 'Unknown request' }; }
  catch (e) { return { ok: false, reason: e.message }; }
}
module.exports = { handleD365, _test: { parseNotes } };
