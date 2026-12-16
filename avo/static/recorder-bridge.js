/*
  Avo Assure live recorder bridge
  Runs test steps in a real browser with Playwright and captures your actions when a step is stuck.
  Listens on http://127.0.0.1:47100 and only accepts requests from pages served on localhost.
  Start:  node recorder-bridge.js        (Start Avo Assure.bat does this for you)
*/
'use strict';
const http = require('http');
let INTEG = null; try { INTEG = require('./integrations.js'); } catch (e) { }
let D365L = null; try { D365L = require('./d365live.js'); } catch (e) { }
const path = require('path');
const fs = require('fs');

function loadPlaywright() {
  const candidates = [path.join(__dirname, 'recorder', 'node_modules', 'playwright'), 'playwright'];
  for (const c of candidates) { try { return require(c); } catch (e) { /* try next */ } }
  console.error('\nPlaywright is not installed. Run "Start Live Recorder.bat" once to install it.\n');
  process.exit(1);
}
const PW = loadPlaywright(); const { chromium } = PW;
const MODE = process.argv[2] === '--worker' ? 'worker' : process.argv[2] === '--run' ? 'cli' : 'server';

const PORT = parseInt(process.env.AVO_BRIDGE_PORT || '47100', 10);
const HEADLESS = process.env.HEADLESS === '1';
const TEST_MODE = process.env.AVO_TEST === '1';
const STATE_DIR = path.join(__dirname, 'recordings');
const STATE_FILE = path.join(STATE_DIR, '.signin-state.json');
const ALLOWED_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

let browser = null, context = null, page = null;
let armed = false;
let captured = [];
let sessionId = null;

/* ---------- capture script injected into every page ---------- */
const CAPTURE = `(() => {
  if (window.__avoCaptureInstalled) return; window.__avoCaptureInstalled = true;
  window.__avoMutN = 0; try { new MutationObserver(m => { window.__avoMutN += m.length; }).observe(document, { subtree: true, childList: true, attributes: true }); } catch (e) { }
  const txt = s => (s || '').replace(/\\s+/g, ' ').trim();
  const roleOf = el => {
    const r = el.getAttribute('role'); if (r) return r;
    const t = el.tagName.toLowerCase(), ty = (el.getAttribute('type') || '').toLowerCase();
    if (t === 'button' || (t === 'input' && ['button', 'submit', 'reset'].includes(ty))) return 'button';
    if (t === 'a' && el.hasAttribute('href')) return 'link';
    if (t === 'select') return 'combobox';
    if (t === 'textarea') return 'textbox';
    if (t === 'input') { if (ty === 'checkbox') return 'checkbox'; if (ty === 'radio') return 'radio'; if (ty === 'number') return 'spinbutton'; return 'textbox'; }
    if (/^h[1-6]$/.test(t)) return 'heading';
    return '';
  };
  const labelOf = el => {
    const al = el.getAttribute('aria-label'); if (al) return txt(al);
    const lb = el.getAttribute('aria-labelledby'); if (lb) { const n = lb.split(' ').map(id => document.getElementById(id)).filter(Boolean).map(x => x.textContent).join(' '); if (txt(n)) return txt(n); }
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) return txt(l.textContent); }
    const wrap = el.closest('label'); if (wrap) return txt(wrap.textContent);
    return '';
  };
  /* a field with no label: use the short text just before it (how most ERP screens lay out labels) */
  const nearLabel = el => {
    let n = el;
    for (let up = 0; up < 3 && n; up++, n = n.parentElement) {
      let p = n.previousElementSibling;
      for (let k = 0; k < 3 && p; k++, p = p.previousElementSibling) {
        if (p.querySelector && p.querySelector('input,textarea,select,button')) break;
        const t = txt(p.innerText || p.textContent); if (t && t.length <= 40 && !/^[\\d\\s.,:-]+$/.test(t)) return t.replace(/[:*]+$/, '').trim();
      }
    }
    return '';
  };
  const human = s => (s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\\-.]+/g, ' ').replace(/\\b(input|txt|tb|fld|ctl)\\b/gi, '').replace(/\\s+/g, ' ').trim();
  const interactive = el => el.closest('button,a,input,select,textarea,[role=button],[role=link],[role=tab],[role=menuitem],[role=treeitem],[role=option],[role=checkbox],[role=combobox],[role=textbox],[role=gridcell],[role=row],[onclick]') || el;
  const describe = raw => {
    const el = interactive(raw);
    const role = roleOf(el);
    const isField = ['textbox', 'combobox', 'spinbutton', 'searchbox'].includes(role);
    const isPw = (el.getAttribute('type') || '').toLowerCase() === 'password';
    const name = isField
      ? (labelOf(el) || txt(el.getAttribute('placeholder')) || txt(el.getAttribute('title')) || nearLabel(el) || human(el.getAttribute('name') || el.id) || (isPw ? 'Password' : '')).slice(0, 60)
      : (labelOf(el) || txt(el.innerText || el.value).slice(0, 80) || txt(el.getAttribute('title')) || txt(el.getAttribute('placeholder')));
    const junk = !isField && (!name || (el === raw && !role && !el.onclick && (txt(raw.innerText).length > 50 || !!(raw.querySelector && raw.querySelector('button,a,input,select,textarea,[role=button],[role=link],[role=menuitem]')))));
    const ctlEl = raw.closest && raw.closest('[data-dyn-controlname]'); const field = el.matches && el.matches('input,textarea,select') ? el : (ctlEl && ctlEl.querySelector && ctlEl.querySelector('input,textarea,select'));
    const fieldLabel = field ? labelOf(field) : '';
    return { role, name, label: fieldLabel, ctl: ctlEl ? ctlEl.getAttribute('data-dyn-controlname') : '', text: isField ? '' : txt(raw.innerText || '').slice(0, 80), junk, field: isField, value: field ? (field.value || '') : txt(raw.innerText || '').slice(0, 120), tag: el.tagName.toLowerCase(), inputType: (el.getAttribute('type') || '').toLowerCase(), id: el.id || '', nameAttr: el.getAttribute('name') || '', placeholder: el.getAttribute('placeholder') || '', title: el.getAttribute('title') || '', testId: el.getAttribute('data-testid') || el.getAttribute('data-dyn-controlname') || '' };
  };
  /* passwords are never sent; a filled password field is reported (without its value) even when typed, pasted or autofilled */
  const pwSent = new WeakMap();
  const flushPasswords = () => { try { document.querySelectorAll('input[type=password]').forEach(p => { if (p.value && pwSent.get(p) !== p.value.length) { pwSent.set(p, p.value.length); const d = describe(p); window.__avoCapture && window.__avoCapture({ action: 'fill', target: d, value: '', secret: true }); } }); } catch (e) { } };
  document.addEventListener('focusout', e => { if (e.isTrusted && e.target && e.target.type === 'password') flushPasswords(); }, true);
  document.addEventListener('submit', e => { flushPasswords(); }, true);
  document.addEventListener('keydown', e => { if (!e.isTrusted) return;
    if (e.key === 'Enter') flushPasswords();
    const mod = e.ctrlKey || e.altKey || e.metaKey; const fk = /^F\\d{1,2}$/.test(e.key);
    if ((!mod && !fk) || ['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    if (mod && !e.altKey && /^[acvxzy]$/i.test(e.key)) return; /* editing shortcuts */
    const k = (e.ctrlKey ? 'Control+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + (e.metaKey ? 'Meta+' : '') + (e.key.length === 1 ? e.key.toUpperCase() : e.key);
    window.__avoCapture && window.__avoCapture({ action: 'press', keys: k, target: { name: 'keyboard', role: '' } }); }, true);
  document.addEventListener('click', e => { if (!e.isTrusted || (e.target.closest && e.target.closest('#__avo_banner'))) return; flushPasswords(); const d = describe(e.target); if (d.junk) return; window.__avoCapture && window.__avoCapture({ action: 'click', target: d, field: ['textbox', 'spinbutton', 'searchbox', 'combobox'].includes(d.role) }); }, true);
  document.addEventListener('change', e => { if (!e.isTrusted) return; const el = e.target; const d = describe(el); let value = el.value;
    if (el.type === 'checkbox') value = el.checked ? 'checked' : 'unchecked';
    if (d.inputType === 'password') { value = ''; pwSent.set(el, (el.value || '').length); }
    window.__avoCapture && window.__avoCapture({ action: el.tagName === 'SELECT' ? 'select' : 'fill', target: d, value, secret: d.inputType === 'password' }); }, true);
  document.addEventListener('keydown', e => { if (!e.isTrusted || e.key !== 'Enter') return; const el = e.target; if (!el || !el.matches || !el.matches('input,textarea,[role=combobox],[role=textbox]')) return;
    const dd = describe(el); window.__avoCapture && window.__avoCapture({ action: 'fill', target: dd, value: dd.inputType === 'password' ? '' : el.value, secret: dd.inputType === 'password', enter: true }); }, true);
})();`;

/* ---------- safe locator building from a Playwright locator chain (no eval) ---------- */
function unq(s) { s = (s || '').trim(); const m = s.match(/^(['"`])([\s\S]*)\1$/); return m ? m[2].replace(/\\(['"`\\])/g, '$1') : s; }
function splitArgs(s) { const out = []; let cur = '', d = 0, q = null; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { cur += c; if (c === '\\') { cur += s[++i] || ''; continue; } if (c === q) q = null; continue; } if (c === "'" || c === '"' || c === '`') { q = c; cur += c; continue; } if ('({['.includes(c)) d++; if (')}]'.includes(c)) d--; if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; continue; } cur += c; } if (cur.trim()) out.push(cur.trim()); return out; }
function parseOpts(s) { const o = {}; if (!s) return o; const nm = s.match(/name:\s*(['"`])([\s\S]*?)\1/); if (nm) o.name = nm[2]; if (/exact:\s*true/.test(s)) o.exact = true; return o; }
function chainCalls(expr) { const calls = []; const re = /\.(getByRole|getByLabel|getByText|getByPlaceholder|getByTitle|getByTestId|getByAltText|locator|first|last|nth)\(/g; let m;
  while ((m = re.exec(expr))) { let i = re.lastIndex, d = 1, q = null; for (; i < expr.length && d > 0; i++) { const c = expr[i]; if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; } if (c === "'" || c === '"' || c === '`') { q = c; continue; } if (c === '(') d++; if (c === ')') d--; } calls.push({ fn: m[1], args: expr.slice(re.lastIndex, i - 1) }); re.lastIndex = i; } return calls; }
function fromExpr(expr, root) {
  const calls = chainCalls(expr || ''); if (!calls.length) return null; let loc = root || page;
  for (const c of calls) { const a = splitArgs(c.args);
    switch (c.fn) {
      case 'getByRole': loc = loc.getByRole(unq(a[0]), parseOpts(a[1])); break;
      case 'getByLabel': loc = loc.getByLabel(unq(a[0]), parseOpts(a[1])); break;
      case 'getByText': loc = loc.getByText(unq(a[0]), parseOpts(a[1])); break;
      case 'getByPlaceholder': loc = loc.getByPlaceholder(unq(a[0]), parseOpts(a[1])); break;
      case 'getByTitle': loc = loc.getByTitle(unq(a[0]), parseOpts(a[1])); break;
      case 'getByTestId': loc = loc.getByTestId(unq(a[0])); break;
      case 'getByAltText': loc = loc.getByAltText(unq(a[0]), parseOpts(a[1])); break;
      case 'locator': loc = loc.locator(unq(a[0])); break;
      case 'first': loc = loc.first(); break;
      case 'last': loc = loc.last(); break;
      case 'nth': loc = loc.nth(parseInt(a[0], 10) || 0); break;
    } }
  return loc;
}
const READ = e => { const i = e.matches('input,textarea,select') ? e : e.querySelector('input,textarea,select'); return ((i ? i.value : e.innerText) || '').trim(); };
const ROLE_FOR = { button: ['button', 'link', 'menuitem', 'tab', 'treeitem'], tab: ['tab'], textbox: ['textbox', 'combobox', 'searchbox'], lookup: ['combobox', 'textbox'], dropdown: ['combobox', 'listbox'], number: ['spinbutton', 'textbox'], date: ['textbox', 'combobox'], checkbox: ['checkbox', 'switch', 'radio'], grid: ['grid', 'row', 'table'], label: [], endpoint: [], cell: [], mailbox: [], folder: [], 'pdf field': [] };
const q = s => JSON.stringify(s);
/* resolution ladder: stored locator, role and name, label, placeholder, title, text; returns the first visible match */
function candidates(t, root) {
  root = root || page;
  const list = []; const name = (t.name || '').trim(); const bare = name.replace(/\s+(button|field|tab|link|list|value)$/i, ''); const short = bare.replace(/\s+(number|no\.?|id|code)$/i, '');
  if (t.expr) { const l = fromExpr(t.expr, root); if (l) list.push([l, t.expr, 'stored locator']); }
  const roles = t.role ? [t.role] : (ROLE_FOR[t.type] || ['button', 'link', 'textbox', 'combobox']);
  for (const nm of [...new Set([bare, name, short])].filter(Boolean)) {
    for (const r of roles) list.push([root.getByRole(r, { name: nm, exact: true }), `page.getByRole(${q(r)}, { name: ${q(nm)}, exact: true })`, 'role and exact name']);
    list.push([root.getByLabel(nm, { exact: true }), `page.getByLabel(${q(nm)}, { exact: true })`, 'label']);
    for (const r of roles) list.push([root.getByRole(r, { name: nm }), `page.getByRole(${q(r)}, { name: ${q(nm)} })`, 'role and name']);
    list.push([root.getByLabel(nm), `page.getByLabel(${q(nm)})`, 'label (partial)']);
    list.push([root.getByPlaceholder(nm), `page.getByPlaceholder(${q(nm)})`, 'placeholder']);
    list.push([root.getByTitle(nm), `page.getByTitle(${q(nm)})`, 'title']);
    list.push([root.getByText(nm, { exact: true }), `page.getByText(${q(nm)}, { exact: true })`, 'visible text']);
  }
  const toks = bare.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (toks.length > 1) { const src = toks.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\W_]+'); const rx = new RegExp('^\\W*' + src + '\\W*$', 'i');
    for (const r of roles) list.push([root.getByRole(r, { name: rx }), `page.getByRole(${q(r)}, { name: /${src}/i })`, 'role and similar name']);
    list.push([root.getByText(rx), `page.getByText(/${src}/i)`, 'similar text']); }
  if (t.testId) list.push([root.locator(`[data-testid=${q(t.testId)}],[data-dyn-controlname=${q(t.testId)}]`), `page.locator(${q(`[data-dyn-controlname=${JSON.stringify(t.testId)}]`)})`, 'control name']);
  return list;
}
/* a value read must be a value: not empty, not just the label, not a heading, button or tab */
async function isValue(loc, t) {
  try { const info = await loc.evaluate(e => ({ role: e.getAttribute('role') || '', tag: e.tagName.toLowerCase(), v: (() => { const i = e.matches('input,textarea,select') ? e : e.querySelector('input,textarea,select'); return ((i ? i.value : e.innerText) || '').trim(); })() }));
    if (/^h[1-6]$/.test(info.tag) || ['heading', 'button', 'tab', 'link', 'menuitem', 'treeitem'].includes(info.role) || info.tag === 'button' || info.tag === 'a') return false;
    const v = info.v.toLowerCase(); if (!v) return false; const n = (t.name || '').toLowerCase(); const sn = n.replace(/\s+(number|no\.?|id|code|value)$/, '');
    if (v === n || v === sn || v === sn + ':') return false; return true; } catch (e) { return false; }
}
function frames() { if (!page) return []; const main = page.mainFrame(); return [main, ...page.frames().filter(f => f !== main && !f.isDetached())]; }
const FILLABLE = e => e.matches('input,textarea,select,[contenteditable=""],[contenteditable=true],[role=textbox],[role=combobox],[role=spinbutton],[role=searchbox]');
const NEXT_FIELD = 'xpath=following::*[self::input[not(@type="hidden")] or self::textarea or self::select][1]';
const NEXT_TEXT = 'xpath=following::*[string-length(normalize-space(text()))>0 or self::input][1]';
async function resolve(t, timeoutMs, read, fill) {
  const end = Date.now() + timeoutMs;
  do {
    const fr = frames(); let cands = fr.flatMap((f, fi) => candidates(t, fi === 0 ? page : f).map(c => [c[0], c[1], fi === 0 ? c[2] : c[2] + ' (in embedded frame)']));
    try { const dlg = page.locator('[role=dialog]:visible, [role=alertdialog]:visible'); const dn = await dlg.count(); if (dn) cands = candidates(t, dlg.nth(dn - 1)).map(c => [c[0], c[1], c[2] + ' (in the open dialog)']).concat(cands); } catch (e) { }
    for (const [loc, expr, how] of cands) {
      try { const n = await loc.count(); if (!n) continue; let f = null; for (let k = 0; k < Math.min(n, 6); k++) { const c = loc.nth(k); if (await c.isVisible()) { f = c; break; } } if (!f) continue;
        /* a label that isn't linked to its field: use the field right after it */
        if (fill && !(await f.evaluate(FILLABLE).catch(() => true))) { const nx = f.locator(NEXT_FIELD); if (await nx.count() && await nx.first().isVisible()) return { loc: nx.first(), expr: expr + `.locator(${q(NEXT_FIELD)})`, how: how + ', field next to it', count: 1 }; continue; }
        if (!read || /control name|stored locator/.test(how) || await isValue(f, t)) return { loc: f, expr: n > 1 ? expr.replace(/\)$/, ')') + '.first()' : expr, how, count: n };
        /* a read that found the caption: the value is the next piece of text */
        const nv = f.locator(NEXT_TEXT); if (await nv.count() && await nv.first().isVisible() && await isValue(nv.first(), t)) return { loc: nv.first(), expr: expr + `.locator(${q(NEXT_TEXT)})`, how: how + ', value next to it', count: 1 };
      } catch (e) { /* try next */ }
    }
    await page.waitForTimeout(250);
  } while (Date.now() < end);
  return null;
}
/* ---------- wait and verify: every action waits for the page to settle and checks it had an effect ---------- */
async function mutTotal() { let n = 0; for (const f of frames()) { try { n += await f.evaluate(() => window.__avoMutN || 0); } catch (e) { } } return n; }
async function settle(maxMs) {
  maxMs = maxMs || 3000; const end = Date.now() + maxMs;
  try { await page.waitForLoadState('domcontentloaded', { timeout: maxMs }); } catch (e) { }
  try { await page.waitForLoadState('networkidle', { timeout: Math.min(1500, maxMs) }); } catch (e) { }
  let last = await mutTotal(); let quiet = 0;
  while (Date.now() < end) { await page.waitForTimeout(150); const n = await mutTotal(); if (n - last <= 2) { if (++quiet >= 2) return; } else quiet = 0; last = n; }
}
async function textSig() { let sig = ''; for (const f of frames()) { try { sig += await f.evaluate(() => { const t = document.body ? document.body.innerText : ''; let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return t.length + ':' + h + ';'; }); } catch (e) { } } return sig; }
async function dialogs() { try { return await page.locator('[role=dialog]:visible, [role=alertdialog]:visible').count(); } catch (e) { return 0; } }
async function snap() { const m0 = await mutTotal(); await page.waitForTimeout(300); const m1 = await mutTotal(); return { text: await textSig(), url: page.url(), mut: m1, rate: Math.max(0, m1 - m0), at: Date.now(), pages: context.pages().length, frames: page.frames().length, dlg: await dialogs() }; }
async function hadEffect(b, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { await page.waitForTimeout(150); try { if (page.url() !== b.url || context.pages().length !== b.pages || page.frames().length !== b.frames) return true; if ((await dialogs()) !== b.dlg) return true; if ((await textSig()) !== b.text) return true;
      const bg = b.rate * ((Date.now() - b.at) / 300); if ((await mutTotal()) - b.mut > bg * 1.5 + 3) return true; } catch (e) { return true; } }
  return false;
}
/* click, then confirm something happened; if the app wasn't ready, click again (up to twice) */
async function clickVerified(el) {
  await el.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => { });
  const ex0 = await el.evaluate(e => [e.getAttribute('aria-expanded'), e.getAttribute('aria-pressed'), e.getAttribute('aria-selected'), e.getAttribute('aria-checked')].join('|'), null, { timeout: 2000 }).catch(() => '');
  const b = await snap(); await el.click();
  const changed = async () => { const ex1 = await el.evaluate(e => [e.getAttribute('aria-expanded'), e.getAttribute('aria-pressed'), e.getAttribute('aria-selected'), e.getAttribute('aria-checked')].join('|'), null, { timeout: 800 }).catch(() => null); return ex1 !== null && ex1 !== ex0; };
  for (let i = 0; i < 2; i++) {
    if (await changed() || await hadEffect(b, 2500)) return { retries: i };
    if (!(await el.isVisible().catch(() => false))) return { retries: i };
    await settle(1500); await el.click({ timeout: 3000 }).catch(() => { });
  }
  return { retries: 2, weak: !(await hadEffect(b, 1500)) };
}
function keysOf(k) { return String(k || 'Enter').replace(/\s*\+\s*/g, '+').split('+').map(p => { const u = p.trim().toUpperCase(); return { CTRL: 'Control', CONTROL: 'Control', ALT: 'Alt', SHIFT: 'Shift', ENTER: 'Enter', RETURN: 'Enter', ESC: 'Escape', ESCAPE: 'Escape', TAB: 'Tab', DEL: 'Delete', DELETE: 'Delete', SPACE: 'Space', WIN: 'Meta', CMD: 'Meta' }[u] || (/^F\d{1,2}$/.test(u) ? u : p.trim().length === 1 ? p.trim().toUpperCase() : p.trim()); }).join('+'); }
let lastClick = null; let optMiss = false;

/* ---------- menu-path navigation: D365 page address, then page search, then the menu with waits and checks ---------- */
const D365_MI = { 'all sales orders': 'SalesTableListPage', 'sales orders': 'SalesTableListPage', 'all purchase orders': 'PurchTableListPage', 'purchase orders': 'PurchTableListPage', 'all customers': 'CustTableListPage', 'customers': 'CustTableListPage', 'all vendors': 'VendTableListPage', 'vendors': 'VendTableListPage', 'released products': 'EcoResProductPerCompanyListPage', 'all released products': 'EcoResProductPerCompanyListPage', 'all quotations': 'SalesQuotationListPage', 'all purchase requisitions': 'PurchReqTableListPage', 'purchase requisitions': 'PurchReqTableListPage', 'general journals': 'LedgerJournalTable3', 'all free text invoices': 'CustFreeInvoiceListPage', 'transfer orders': 'InventTransferOrder', 'production orders': 'ProdTableListPage', 'all production orders': 'ProdTableListPage', 'pending vendor invoices': 'VendorInvoiceWorkspace', 'all products and product masters': 'EcoResProductListPage', 'workspaces': 'DefaultDashboard' };
async function pageShows(name, ms) { const r = await resolve({ name, type: 'heading' }, ms || 4000); if (r) return true; try { return (await page.title()).toLowerCase().includes(name.toLowerCase()); } catch (e) { return false; } }
/* menu levels match their exact name (so “Sales orders” never clicks “All sales orders”) */
async function findExact(name, ms) {
  const end = Date.now() + ms;
  while (true) {
    for (const f of frames()) {
      const cands = [...['link', 'menuitem', 'treeitem', 'button', 'tab'].map(r => f.getByRole(r, { name, exact: true })), f.getByText(name, { exact: true })];
      for (const loc of cands) { try { const n = await loc.count(); for (let i = 0; i < Math.min(n, 5); i++) { const l = loc.nth(i); if (await l.isVisible()) return { loc: l, expr: '' }; } } catch (e) { } }
    }
    if (Date.now() > end) return null; await page.waitForTimeout(250);
  }
}
async function navigatePath(v) {
  /* "Menu > Path > Page [mi=MenuItemName]": D365 opens the menu item directly (RSAT migrations carry it) */
  const mim = /\s*\[mi=([\w.]+)\]\s*$/.exec(v); const forcedMi = mim && mim[1]; if (mim) v = v.slice(0, mim.index);
  const parts = v.split(/\s*>\s*/).filter(Boolean); const leaf = parts[parts.length - 1]; const done = [];
  await settle(3000);
  const url = page.url(); const isD365 = /dynamics\.com|\/\?cmp=|mi=/i.test(url);
  /* 1. D365: known pages open directly by menu item */
  if (isD365) { const mi = forcedMi || D365_MI[leaf.toLowerCase()];
    if (mi) { try { const u = new URL(url); u.search = ''; const cmp = new URL(url).searchParams.get('cmp'); u.searchParams.set('cmp', cmp || ''); if (!cmp) u.searchParams.delete('cmp'); u.searchParams.set('mi', mi);
      await page.goto(u.toString(), { waitUntil: 'domcontentloaded' }); try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch (e) { } await settle(4000); lastClick = null; return { ok: true, how: 'page address (' + mi + ')' }; } catch (e) { } } }
  /* 2. the application's page search (D365 “Search for a page”) */
  for (const box of ['Search for a page', 'Search for a page or feature']) {
    let r = await resolve({ name: box, type: 'textbox' }, 800);
    if (!r && isD365) { const b = await resolve({ name: 'Search', type: 'button' }, 800); if (b) { await clickVerified(b.loc).catch(() => { }); r = await resolve({ name: box, type: 'textbox' }, 2000); } }
    if (!r) continue;
    await r.loc.fill(leaf); await page.waitForTimeout(1200);
    const opts = page.getByRole('option'); const n = await opts.count().catch(() => 0); let pick = null;
    for (let i = 0; i < n; i++) { const t = ((await opts.nth(i).innerText().catch(() => '')) || '').toLowerCase(); if (!t.includes(leaf.toLowerCase())) continue; if (!pick) pick = opts.nth(i); if (parts.length > 1 && t.includes(parts[0].toLowerCase())) { pick = opts.nth(i); break; } }
    if (pick) { await clickVerified(pick); await settle(4000); lastClick = null; return { ok: true, how: 'page search' }; }
    await r.loc.fill('').catch(() => { }); await page.keyboard.press('Escape').catch(() => { });
  }
  /* 3. the menu: open the navigation pane when needed, click each level, wait and check each click */
  let opened = false;
  for (let i = 0; i < parts.length; i++) { const part = parts[i]; const isLeaf = i === parts.length - 1;
    let r = await findExact(part, isLeaf ? 3000 : 2000);
    if (!r && !opened) { opened = true;
      for (const o of ['Modules', 'Expand the navigation pane', 'Open navigation menu', 'Navigation menu', 'Navigation', 'Menu', 'App launcher']) { const ro = await resolve({ name: o, type: 'button' }, 700); if (!ro) continue; await clickVerified(ro.loc).catch(() => { }); await settle(2000); r = await findExact(part, 2500); if (r) break; } }
    if (!r) { if (!isLeaf) continue; /* a group heading that isn't clickable */ return { ok: false, stuck: true, notFound: true, nav: part, done, reason: `Couldn’t find “${part}” in the navigation` }; }
    const c = await clickVerified(r.loc); done.push({ name: part, expr: r.expr }); await settle(isLeaf ? 4000 : 1500);
    if (c.weak && !isLeaf) continue;
  }
  lastClick = null;
  if (!(await pageShows(leaf, 5000))) return { ok: true, how: 'menu path', weak: true };
  return { ok: true, how: 'menu path' };
}
async function shot() { try { const b = await page.screenshot({ type: 'jpeg', quality: 45 }); return 'data:image/jpeg;base64,' + b.toString('base64'); } catch (e) { return null; } }

/* ---------- step execution ---------- */
async function runStep(s) {
  const t = s.target || {}; const v = s.value == null ? '' : String(s.value); const wait = Math.max(500, Math.min(60000, s.timeoutMs || 10000));
  if (s.a === 'Navigate') {
    if (/^https?:\/\//i.test(v)) { lastClick = null; await page.goto(v, { waitUntil: 'domcontentloaded' }); try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch (e) { } await settle(4000); return { ok: true, how: 'address' }; }
    return await navigatePath(v);
  }
  if (s.a === 'Wait') { await page.waitForTimeout(Math.min(30000, (parseFloat(v) || 1) * 1000)); return { ok: true }; }
  if (s.a === 'Manual') return { ok: false, stuck: true, reason: 'This step needs a person: ' + v };
  if (['Enter', 'Select', 'Write cell'].includes(s.a) && s.missingData) return { ok: false, stuck: true, reason: `No data for ${t.name}. Type the value in the browser.` };
  const verify = s.verify !== false;
  await page.waitForTimeout(Math.max(0, Math.min(5000, s.delayMs === undefined ? 300 : +s.delayMs || 0)));
  if (verify) await settle(3000);
  if (s.a === 'Press' && !t.name && !t.expr) { const b = await snap(); await page.keyboard.press(keysOf(v)); if (verify) { await hadEffect(b, 1500); await settle(3000); } lastClick = null; return { ok: true, how: 'keyboard' }; }
  const read = s.a === 'Extract' || (s.a === 'Verify' && t.role !== 'heading' && !/^is /i.test(v));
  const fill = ['Enter', 'Write cell'].includes(s.a);
  let r = await resolve(t, s.optional ? (optMiss ? 900 : Math.min(wait, 3500)) : wait, read, fill);
  if (s.optional) optMiss = !r; else optMiss = false;
  let recovered = false;
  /* not there: the previous click may not have registered (menu didn't open). Click it again once, then look again */
  if (!r && !s.optional && verify && lastClick) { const pr = await resolve(lastClick, 1500); if (pr) { await clickVerified(pr.loc).catch(() => { }); await settle(2500); r = await resolve(t, Math.max(3000, wait / 2), read, fill); recovered = !!r; } }
  if (!r && s.optional) return { ok: false, notFound: true };
  if (!r) return { ok: false, stuck: true, notFound: true, reason: `“${t.name || 'The element'}” isn’t on this page yet` };
  const el = r.loc;
  switch (s.a) {
    case 'Click': { lastClick = null; const c = verify ? await clickVerified(el) : (await el.click(), {}); lastClick = { ...t, expr: r.expr }; if (verify) await settle(3000);
      if (c.weak && !s.optional) return { ok: false, stuck: true, noEffect: true, expr: r.expr, reason: `Clicked “${t.name}” 3 times but nothing changed on the page` };
      return { ok: true, expr: r.expr, how: r.how, ambiguous: r.count > 1, retries: c.retries || 0, weak: !!c.weak, recovered }; }
    case 'Press': await el.press(keysOf(v)); break;
    case 'Enter': case 'Write cell': {
      await el.fill(v);
      if (verify && v && !/password/i.test(await el.getAttribute('type').catch(() => '') || '')) { const got = await el.inputValue().catch(() => v); if (got !== v) { await el.fill(''); await el.pressSequentially(v, { delay: 25 }); } }
      break; }
    case 'Select': {
      const tag = await el.evaluate(e => e.tagName.toLowerCase());
      if (tag === 'select') await el.selectOption({ label: v }).catch(() => el.selectOption(v));
      else if (/^(checked|unchecked)$/.test(v)) await el.setChecked(v === 'checked');
      else { await el.fill(v); await el.press('Tab').catch(() => { }); }
      break; }
    case 'Verify': {
      const want = v.trim(); if (!want || /^is (shown|calculated|visible)$/i.test(want)) break;
      const got = await el.evaluate(READ);
      if (!got.toLowerCase().includes(want.replace(/^shows /i, '').toLowerCase())) return { ok: false, failed: true, reason: `Expected “${want}”, found “${got.slice(0, 80)}”`, expr: r.expr, how: r.how };
      break; }
    case 'Extract': { let got = await el.evaluate(READ); if (t.pick === 'first') got = got.split(/\s+[:|-]\s+|\s+/)[0]; try { await page.waitForLoadState('networkidle', { timeout: 3000 }); } catch (e) { } return { ok: true, value: got, expr: r.expr, how: r.how }; }
    default: return { ok: false, stuck: true, reason: `“${s.a}” steps need the desktop or server runner, not the browser` };
  }
  lastClick = null;
  if (verify) await settle(3000); else { try { await page.waitForLoadState('networkidle', { timeout: 4000 }); } catch (e) { } }
  return { ok: true, expr: r.expr, how: r.how, ambiguous: r.count > 1, recovered };
}

/* ---------- banner inside the browser while waiting for the user ---------- */
async function banner(text) {
  if (!page) return;
  try { await page.evaluate(t => {
    let d = document.getElementById('__avo_banner');
    if (!t) { if (d) d.remove(); return; }
    if (!d) { d = document.createElement('div'); d.id = '__avo_banner'; document.documentElement.appendChild(d); }
    d.setAttribute('style', 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:min(720px,92vw);background:#B45309;color:#fff;font:600 13px/1.4 Segoe UI,Arial,sans-serif;padding:9px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);pointer-events:none');
    d.textContent = t;
  }, text || ''); } catch (e) { }
}
/* ---------- session ---------- */
async function start(body) {
  const win = body.win && body.win.w > 300 ? body.win : null;
  if (browser && browser.isConnected() && !HEADLESS) { try { await browser.close(); } catch (e) { } browser = null; }
  const args = HEADLESS ? [] : (win ? [`--window-position=${Math.round(win.x)},${Math.round(win.y)}`, `--window-size=${Math.round(win.w)},${Math.round(win.h)}`] : ['--start-maximized']);
  if (!browser || !browser.isConnected()) browser = await chromium.launch({ headless: HEADLESS, args });
  if (context) { try { await context.close(); } catch (e) { } }
  const opts = HEADLESS ? { viewport: { width: 1366, height: 820 } } : { viewport: null };
  if (body.reuseSignIn === false) { try { if (fs.existsSync(STATE_FILE)) fs.unlinkSync(STATE_FILE); } catch (e) { } }
  if (fs.existsSync(STATE_FILE) && body.reuseSignIn !== false) opts.storageState = STATE_FILE;
  context = await browser.newContext(opts);
  await context.exposeBinding('__avoCapture', (_src, payload) => { if (armed && payload && payload.target) captured.push({ ...payload, at: Date.now() }); });
  await context.addInitScript(CAPTURE);
  page = await context.newPage();
  context.on('page', p => { page = p; });
  sessionId = Math.random().toString(36).slice(2, 10); armed = false; captured = [];
  if (body.url) { try { await page.goto(body.url, { waitUntil: 'domcontentloaded' }); } catch (e) { return { ok: false, reason: 'Couldn’t open ' + body.url + ': ' + e.message.split('\n')[0] }; } }
  try { await page.bringToFront(); } catch (e) { }
  return { ok: true, session: sessionId };
}
async function stop(body) {
  if (context) { try { if (body.saveSignIn !== false) { fs.mkdirSync(STATE_DIR, { recursive: true }); await context.storageState({ path: STATE_FILE }); } } catch (e) { } try { await context.close(); } catch (e) { } }
  context = null; page = null; sessionId = null; armed = false; captured = [];
  return { ok: true };
}

/* ---------- http ---------- */
function send(res, code, obj, origin) {
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Private-Network': 'true', 'Vary': 'Origin' };
  if (origin) h['Access-Control-Allow-Origin'] = origin;
  res.writeHead(code, h); res.end(JSON.stringify(obj));
}
function readBody(req) { return new Promise((ok, bad) => { let d = ''; req.on('data', c => { d += c; if (d.length > 2e6) { bad(new Error('too large')); req.destroy(); } }); req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { bad(e); } }); }); }
let busy = Promise.resolve();
const serial = fn => (busy = busy.then(fn, fn));

/* ====================== execution: workers, batches, command line ====================== */
const { spawn } = require('child_process');
/* one worker = one test case in its own browser process, so cases run in parallel safely */
async function launchFor(browserName, headless) {
  const b = String(browserName || 'chromium').toLowerCase();
  if (b === 'firefox') return PW.firefox.launch({ headless });
  if (b === 'webkit' || b === 'safari') return PW.webkit.launch({ headless });
  if (b === 'chrome' || b === 'msedge' || b === 'edge') { try { return await chromium.launch({ headless, channel: b === 'edge' ? 'msedge' : b }); } catch (e) { return chromium.launch({ headless }); } }
  return chromium.launch({ headless });
}
async function pageFacts() { try { return await page.evaluate(() => { const t = s => (s || '').replace(/\s+/g, ' ').trim(); const msgs = [...document.querySelectorAll('[role=alert],[role=status],[aria-live],.error,.errors,[class*="error"],[class*="message"],[class*="Message"],[class*="notification"]')].map(e => t(e.innerText)).filter(x => x && x.length < 300).slice(0, 5); return { title: document.title, url: location.href, messages: [...new Set(msgs)], heading: t((document.querySelector('h1,h2,[role=heading]') || {}).innerText || '').slice(0, 120) }; }); } catch (e) { return {}; } }
async function workerMain(jobFile, outFile) {
  const J = JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  const res = { id: J.job.id, name: J.job.name, browser: J.browser, status: 'running', startedAt: Date.now(), steps: [], outputs: { ...(J.outputs || {}) }, attempt: J.job.attempt || 1 };
  const save = () => { try { fs.writeFileSync(outFile, JSON.stringify(res)); } catch (e) { } };
  const envv = k => process.env['AVO_' + k] || (J.env || {})[k] || '';
  const fillv = v => String(v == null ? '' : v).replace(/\{\{([^}]+)\}\}/g, (m, k) => res.outputs[k.trim()] !== undefined ? res.outputs[k.trim()] : m).replace(/\$\{(\w+)\}/g, (m, k) => envv(k) || m);
  save();
  try {
    browser = await launchFor(J.browser, J.headless !== false);
    context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, ...(J.reuseSignIn && fs.existsSync(STATE_FILE) ? { storageState: STATE_FILE } : {}) });
    await context.exposeBinding('__avoCapture', () => { }); await context.addInitScript(CAPTURE);
    page = await context.newPage(); context.on('page', p => { page = p; });
    for (let i = 0; i < J.job.plan.length; i++) {
      const st = J.job.plan[i]; const t0 = Date.now();
      const step = { ...st, value: fillv(st.value), verify: J.verify !== false, delayMs: J.delayMs, timeoutMs: J.timeoutMs || 10000 };
      if (/\{\{[^}]+\}\}|\$\{\w+\}/.test(step.value)) { step.missingData = true; }
      let r; try { r = await runStep(step); } catch (e) { r = { ok: false, reason: e.message.split('\n')[0] }; }
      const rec = { i, a: st.a, tmpl: /\{\{/.test(st.value || '') ? st.value : undefined, label: st.label, group: st.group, expected: st.expected || '', ok: !!r.ok, how: r.how || '', reason: r.reason || '', ms: Date.now() - t0, optional: !!st.optional, healed: !!(st.target && st.target.expr && r.expr && r.expr !== st.target.expr && r.ok), expr: r.expr || '' };
      if (r.ok && st.a === 'Extract' && st.out) { res.outputs[st.out] = r.value; rec.value = r.value; }
      if (!r.ok && st.optional) { rec.skipped = true; rec.ok = true; }
      if (J.screenshots === 'all' || (!rec.ok && !rec.skipped)) rec.shot = await shot();
      if (!rec.ok) rec.actual = await pageFacts();
      res.steps.push(rec); save();
      if (!rec.ok) { res.status = 'failed'; break; }
    }
    if (res.status === 'running') { res.status = 'passed'; res.finalShot = await shot(); }
  } catch (e) { res.status = 'error'; res.error = e.message.split('\n')[0]; }
  res.endedAt = Date.now(); save();
  try { if (browser) await browser.close(); } catch (e) { }
}

/* email: reports and execution summaries through the company's SMTP server (nodemailer, installed by Start Live Recorder.bat) */
async function sendMail(b) {
  let nm = null; for (const c of [path.join(__dirname, 'recorder', 'node_modules', 'nodemailer'), 'nodemailer']) { try { nm = require(c); break; } catch (e) { } }
  if (!nm) return { ok: false, reason: 'Email support is not installed: run “Start Live Recorder.bat” once more' };
  const S = b.smtp || {}; if (!S.host || !b.to) return { ok: false, reason: 'Mail server and recipients are needed' };
  const port = +S.port || 587;
  const tr = nm.createTransport({ host: S.host, port, secure: port === 465, auth: S.user ? { user: S.user, pass: S.pass || '' } : undefined });
  try { const info = await tr.sendMail({ from: S.from || S.user, to: b.to, subject: b.subject || 'Avo Assure report', html: b.html || '', attachments: (b.attach || []).map(a => ({ filename: a.filename, content: a.content })) }); return { ok: true, id: info.messageId }; }
  catch (e) { return { ok: false, reason: e.message.split('\n')[0] }; }
}
const RUNS = {};
function runDir(id) { const d = path.join(STATE_DIR, 'runs', String(id).replace(/[^\w-]/g, '')); fs.mkdirSync(d, { recursive: true }); return d; }
function batchStart(b) {
  const id = String(b.runId || Date.now()).replace(/[^\w-]/g, ''); if (RUNS[id] && RUNS[id].state === 'running') return { ok: false, reason: 'That run is already going' };
  const dir = runDir(id); const browsers = (b.browsers && b.browsers.length ? b.browsers : ['chromium']);
  const jobs = []; (b.jobs || []).forEach(j => { const makes = (j.plan || []).filter(p => p.out).map(p => p.out); const needs = [...new Set((j.plan || []).flatMap(p => [...String(p.value || '').matchAll(/\{\{([^}]+)\}\}/g)].map(m => m[1].trim())))].filter(n => !makes.includes(n)); browsers.forEach(br => jobs.push({ ...j, makes, needs, key: j.id + '@' + br, browser: br, state: 'queued', attempt: 1 })); });
  RUNS[id] = { id, dir, jobs, outputs: {}, workers: Math.max(1, Math.min(8, +b.workers || 1)), running: 0, procs: {}, state: 'running', onFailure: b.onFailure || 'continue', retries: Math.max(0, Math.min(3, b.retries === undefined ? 1 : +b.retries)), opts: { headless: b.headless !== false, verify: b.verify !== false, delayMs: b.delayMs, timeoutMs: b.timeoutMs, screenshots: b.screenshots || 'failures', env: b.env || {}, reuseSignIn: !!b.reuseSignIn }, startedAt: Date.now(), onDone: b.onDone };
  pump(id); return { ok: true, runId: id, jobs: jobs.length };
}
function pump(id) {
  const R = RUNS[id]; if (!R || R.state !== 'running') return;
  while (R.running < R.workers) {
    const ready = x => x.state === 'queued' && (x.needs || []).every(n => !R.jobs.some(o => o !== x && o.browser === x.browser && (o.makes || []).includes(n) && (o.state === 'queued' || o.state === 'running')));
    const j = R.jobs.find(ready); if (!j) break;
    j.state = 'running'; R.running++;
    const base = path.join(R.dir, j.key.replace(/[^\w@-]/g, '_') + '-' + j.attempt); j.out = base + '.result.json';
    const jf = base + '.job.json'; const { env: secretEnv, ...opts } = R.opts; fs.writeFileSync(jf, JSON.stringify({ job: { id: j.id, name: j.name, plan: j.plan, attempt: j.attempt }, browser: j.browser, outputs: (R.outputsBy || {})[j.browser] || {}, ...opts }));
    const envAdd = {}; Object.entries(secretEnv || {}).forEach(([k, v]) => { if (/^\w+$/.test(k)) envAdd['AVO_' + k] = String(v); });
    const child = spawn(process.execPath, [__filename, '--worker', jf, j.out], { env: { ...process.env, ...envAdd }, stdio: 'ignore' }); R.procs[j.key] = child;
    child.on('exit', () => { R.running--; delete R.procs[j.key]; try { fs.unlinkSync(jf); } catch (e) { }
      let r = {}; try { r = JSON.parse(fs.readFileSync(j.out, 'utf8')); } catch (e) { r = { status: 'error', error: 'The worker stopped before writing results' }; }
      j.result = r; j.state = r.status === 'passed' ? 'passed' : 'failed'; R.outputsBy = R.outputsBy || {}; R.outputsBy[j.browser] = { ...(R.outputsBy[j.browser] || {}), ...(r.outputs || {}) };
      if (j.state === 'failed') {
        if (R.onFailure === 'rerun' && j.attempt <= R.retries) { j.history = (j.history || []).concat([r]); j.attempt++; j.state = 'queued'; j.result = null; }
        else if (R.onFailure === 'halt') { R.jobs.forEach(x => { if (x.state === 'queued') x.state = 'skipped'; }); Object.values(R.procs).forEach(p => { try { p.kill(); } catch (e) { } }); }
      }
      if (!R.jobs.some(x => x.state === 'queued' || x.state === 'running')) { R.state = 'done'; R.endedAt = Date.now(); if (R.onDone) R.onDone(R); }
      pump(id); });
  }
}
function batchStatus(id) {
  const R = RUNS[id]; if (!R) return { ok: false, reason: 'No such run' };
  return { ok: true, runId: id, state: R.state, startedAt: R.startedAt, endedAt: R.endedAt, jobs: R.jobs.map(j => { let r = j.result; if (!r && j.state === 'running') { try { r = JSON.parse(fs.readFileSync(j.out, 'utf8')); } catch (e) { r = null; } } return { id: j.id, key: j.key, name: j.name, browser: j.browser, state: j.state, attempt: j.attempt, history: (j.history || []).map(h => ({ status: h.status, steps: h.steps.length, failed: (h.steps.find(s => !s.ok) || {}).label })), result: r }; }) };
}
function batchStop(id) { const R = RUNS[id]; if (!R) return { ok: false }; R.jobs.forEach(x => { if (x.state === 'queued') x.state = 'skipped'; }); Object.values(R.procs).forEach(p => { try { p.kill(); } catch (e) { } }); R.state = 'done'; return { ok: true }; }
/* command line: node recorder-bridge.js --run package.json [--out folder] [--workers N] [--browser chromium,firefox] [--headed] */
function cliArgs() { const a = process.argv.slice(3); const o = { file: a[0] }; for (let i = 1; i < a.length; i++) { if (a[i] === '--out') o.out = a[++i]; else if (a[i] === '--workers') o.workers = +a[++i]; else if (a[i] === '--browser') o.browsers = a[++i].split(','); else if (a[i] === '--headed') o.headed = true; } return o; }
function xmlEsc(s) { return String(s == null ? '' : s).replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c])); }
function writeReports(R, out) {
  fs.mkdirSync(out, { recursive: true }); const S = batchStatus(R.id); fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(S, null, 2));
  const fails = S.jobs.filter(j => j.state !== 'passed');
  const junit = `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites name="Avo Assure" tests="${S.jobs.length}" failures="${fails.length}">\n<testsuite name="${xmlEsc(R.pkgName || 'Execution')}" tests="${S.jobs.length}" failures="${fails.length}">\n` + S.jobs.map(j => { const r = j.result || {}; const f = (r.steps || []).find(s => !s.ok); const secs = r.endedAt ? ((r.endedAt - r.startedAt) / 1000).toFixed(1) : '0'; return `<testcase classname="${xmlEsc(j.browser)}" name="${xmlEsc(j.name)}" time="${secs}">${j.state === 'passed' ? '' : `<failure message="${xmlEsc(f ? f.reason : r.error || j.state)}">${xmlEsc(f ? `Step: ${f.label}\nExpected: ${f.expected}\nActual: ${f.reason}` : '')}</failure>`}</testcase>`; }).join('\n') + '\n</testsuite>\n</testsuites>\n';
  fs.writeFileSync(path.join(out, 'junit.xml'), junit);
  const html = `<!doctype html><meta charset="utf-8"><title>Avo Assure execution report</title><style>body{font-family:Segoe UI,Arial,sans-serif;margin:32px;color:#141B3D}h1{margin:0 0 8px}.p{color:#2F6E35}.f{color:#B42318}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #E4E4F0;padding:8px;text-align:left;vertical-align:top}img{max-width:420px;border:1px solid #ccc}</style><h1>${xmlEsc(R.pkgName || 'Execution')}</h1><p>${S.jobs.length - fails.length} passed, ${fails.length} failed · ${new Date(S.startedAt).toLocaleString()}</p><table><tr><th>Test case</th><th>Browser</th><th>Result</th><th>Details</th></tr>` + S.jobs.map(j => { const r = j.result || {}; const f = (r.steps || []).find(s => !s.ok); return `<tr><td>${xmlEsc(j.name)}</td><td>${xmlEsc(j.browser)}</td><td class="${j.state === 'passed' ? 'p' : 'f'}">${j.state}</td><td>${f ? `<b>${xmlEsc(f.label)}</b><br>Expected: ${xmlEsc(f.expected || 'step completes')}<br>Actual: ${xmlEsc(f.reason)}${f.shot ? `<br><img src="${f.shot}">` : ''}` : r.error ? xmlEsc(r.error) : ''}</td></tr>`; }).join('') + '</table>';
  fs.writeFileSync(path.join(out, 'report.html'), html);
  return fails.length;
}
async function cliMain() {
  const o = cliArgs(); if (!o.file) { console.error('Usage: node recorder-bridge.js --run execution-package.json [--out reports] [--workers N] [--browser chromium,firefox] [--headed]'); process.exit(2); }
  const P = JSON.parse(fs.readFileSync(o.file, 'utf8')); const C = P.config || {};
  console.log(`Avo Assure: running "${P.name}" (${P.jobs.length} test cases)`);
  const r = batchStart({ runId: 'cli-' + Date.now(), jobs: P.jobs, browsers: o.browsers || C.browsers, workers: o.workers || C.parallel, headless: o.headed ? false : C.headless !== false, onFailure: P.onFailure, retries: C.retries, verify: C.verify, delayMs: C.delayMs, timeoutMs: C.timeoutMs, screenshots: C.screenshots });
  const R = RUNS[r.runId]; R.pkgName = P.name;
  await new Promise(done => { R.onDone = done; if (R.state === 'done') done(); });
  const fails = writeReports(R, o.out || 'avo-reports');
  console.log(`Done: ${R.jobs.length - fails} passed, ${fails} failed. Reports in ${o.out || 'avo-reports'} (report.html, junit.xml, results.json)`);
  process.exit(fails ? 1 : 0);
}

const server = MODE !== 'server' ? null : http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  if (origin && !ALLOWED_ORIGIN.test(origin)) return send(res, 403, { ok: false, reason: 'Only Avo Assure on this computer can use the recorder.' });
  if (req.method === 'OPTIONS') return send(res, 204, {}, origin);
  const url = new URL(req.url, 'http://127.0.0.1');
  try {
    if (req.method === 'GET' && url.pathname === '/batch') return send(res, 200, batchStatus(url.searchParams.get('run') || ''), origin);
    if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true, app: 'avo-assure-recorder', version: 1, session: sessionId, headless: HEADLESS }, origin);
    if (req.method === 'GET' && url.pathname === '/captured') { const out = captured; captured = []; return send(res, 200, { ok: true, items: out }, origin); }
    if (req.method !== 'POST') return send(res, 404, { ok: false }, origin);
    const body = await readBody(req);
    let out;
    switch (url.pathname) {
      case '/start': out = await serial(() => start(body)); break;
      case '/batch': out = batchStart(body); break;
      case '/mail': out = await sendMail(body); break;
      case '/batch/stop': out = batchStop(String(body.runId || '')); break;
      case '/step': if (!page) { out = { ok: false, reason: 'No browser session. Start recording again.' }; break; }
        out = await serial(async () => { try { return await runStep(body); } catch (e) { return { ok: false, stuck: true, reason: e.message.split('\n')[0] }; } });
        if (body.screenshot !== false && page) out.shot = await shot(); break;
      case '/arm': armed = true; captured = []; await banner(body.message || ''); try { await page.bringToFront(); } catch (e) { } out = { ok: true }; break;
      case '/disarm': armed = false; captured = []; await banner(''); out = { ok: true }; break;
      case '/read': out = await serial(async () => { const r = await resolve(body.target || {}, 1500); if (!r) return { ok: false }; return { ok: true, value: await r.loc.evaluate(READ), expr: r.expr }; }); break;
      case '/probe': out = await serial(async () => { const r = await resolve(body.target || {}, Math.max(300, Math.min(5000, body.timeoutMs || 1500)), !!body.read); return { ok: true, found: !!r, expr: r && r.expr }; }); break;
      case '/shot': out = { ok: true, shot: page ? await shot() : null }; break;
      case '/stop': out = await serial(() => stop(body)); break;
      case '/d365/discover': case '/d365/notes': case '/d365/data': case '/llm/test': case '/llm/intent': out = D365L ? await D365L.handleD365(url.pathname, body) : { ok: false, reason: 'd365live.js is missing next to recorder-bridge.js' }; break;
      case '/mig/ado/plans': case '/mig/ado/suites': case '/mig/ado/fetch': case '/mig/ado/results': out = INTEG && INTEG.handleMig ? await INTEG.handleMig(url.pathname, body) : { ok: false, reason: 'integrations.js next to recorder-bridge.js is out of date' }; break;
      case '/int/test': case '/int/list': case '/int/expand': case '/int/publish': out = INTEG ? await INTEG.handle(url.pathname, body) : { ok: false, reason: 'integrations.js is missing next to recorder-bridge.js' }; break;
      case '/clear': out = await serial(async () => {
        try { if (fs.existsSync(STATE_FILE)) fs.unlinkSync(STATE_FILE); } catch (e) { }
        if (!context) return { ok: true, cleared: 'saved sign-in' };
        try { await context.clearCookies(); } catch (e) { }
        for (const pg of context.pages()) {
          try { const cdp = await context.newCDPSession(pg); await cdp.send('Network.clearBrowserCache'); await cdp.send('Storage.clearDataForOrigin', { origin: new URL(pg.url()).origin, storageTypes: 'all' }).catch(() => { }); await cdp.detach(); } catch (e) { }
          try { await pg.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { } }); } catch (e) { }
        }
        if (body.reload !== false && page) { try { await page.reload({ waitUntil: 'domcontentloaded' }); } catch (e) { } }
        return { ok: true, cleared: 'cache, cookies, storage and saved sign-in' };
      }); break;
      case '/test/act': if (!TEST_MODE) { out = { ok: false }; break; } /* test-only: simulate a user acting in the browser */
        if (body.press) { await page.keyboard.press(body.press); out = { ok: true }; break; }
        if (body.setValue !== undefined) { await page.locator(body.selector).first().evaluate((e, v) => { e.value = v; }, body.setValue); out = { ok: true }; break; }
        { const l = page.locator(body.selector).first(); if (body.fill !== undefined) { await l.click(); await l.fill(body.fill); await l.press('Tab'); } else await l.click(); out = { ok: true }; } break;
      default: return send(res, 404, { ok: false }, origin);
    }
    return send(res, 200, out, origin);
  } catch (e) { return send(res, 500, { ok: false, reason: e.message }, origin); }
});
if (MODE === 'worker') { workerMain(process.argv[3], process.argv[4]).then(() => process.exit(0), () => process.exit(1)); }
else if (MODE === 'cli') { cliMain(); }
else {
server.on('error', e => { if (e.code === 'EADDRINUSE') { console.error(`\nPort ${PORT} is in use: the live recorder may already be running.\n`); process.exit(1); } throw e; });
server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Avo Assure live recorder is ready on http://127.0.0.1:${PORT}`);
  console.log('  Keep this window open while recording. Press Ctrl+C to stop.\n');
});
const shutdown = async () => { try { await stop({ saveSignIn: true }); if (browser) await browser.close(); } catch (e) { } process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
}
