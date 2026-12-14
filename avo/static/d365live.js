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
  const ids = (rows, re) => [...new Set((rows || []).map(x => pick(x, re)).filter(Boolean).map(String))].sort();
  const stock = {};
  (raw.onhand || []).forEach(x => { const it = pick(x, /^ItemNumber$|ItemId/i), wh = pick(x, /Warehouse/i), q = Number(pick(x, /Available.*OnHand|OnHand.*Quantity|AvailPhysical|PhysicalInventory/i)); if (it && wh && !isNaN(q)) { stock[it] = stock[it] || {}; stock[it][wh] = (stock[it][wh] || 0) + q; } });
  return {
    ok: true, read, at: new Date().toISOString(),
    data: { legalEntities: ids(raw.legalEntities, /^LegalEntityId$|DataArea/i), customers: ids(raw.customers, /^CustomerAccount$/i), vendors: ids(raw.vendors, /^VendorAccountNumber$|^VendorAccount$/i), items: ids(raw.items, /^ItemNumber$/i), warehouses: ids(raw.warehouses, /^WarehouseId$/i), stock }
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
async function handleD365(path, body) {
  try { if (path === '/d365/discover') return await discover(body || {}); if (path === '/d365/notes') return await notes(body || {}); return { ok: false, reason: 'Unknown request' }; }
  catch (e) { return { ok: false, reason: e.message }; }
}
module.exports = { handleD365, _test: { parseNotes } };
