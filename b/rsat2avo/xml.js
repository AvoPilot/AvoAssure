'use strict';
/* A small, tolerant XML reader for Task Recorder exports and Office Open XML parts.
   No dependencies: customers often run this on locked-down machines. */
const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e] !== undefined ? ENT[e] : m;
});
const local = n => n.includes(':') ? n.slice(n.indexOf(':') + 1) : n;

function parse(xml) {
  const root = { name: '#document', attrs: {}, children: [], text: '' };
  const stack = [root]; let i = 0; const n = xml.length;
  while (i < n) {
    const lt = xml.indexOf('<', i);
    const textEnd = lt === -1 ? n : lt;
    if (textEnd > i) { const t = xml.slice(i, textEnd); stack[stack.length - 1].text += decode(t); }
    if (lt === -1) break;
    if (xml.startsWith('<!--', lt)) { const e = xml.indexOf('-->', lt + 4); i = e === -1 ? n : e + 3; continue; }
    if (xml.startsWith('<![CDATA[', lt)) { const e = xml.indexOf(']]>', lt + 9); stack[stack.length - 1].text += xml.slice(lt + 9, e === -1 ? n : e); i = e === -1 ? n : e + 3; continue; }
    if (xml.startsWith('<?', lt) || xml.startsWith('<!', lt)) { const e = xml.indexOf('>', lt + 2); i = e === -1 ? n : e + 1; continue; }
    if (xml[lt + 1] === '/') { const e = xml.indexOf('>', lt); const nm = xml.slice(lt + 2, e).trim();
      for (let k = stack.length - 1; k > 0; k--) { if (stack[k].qname === nm) { stack.length = k; break; } }
      i = e + 1; continue; }
    /* start tag: find its end, respecting quoted attribute values */
    let j = lt + 1, q = null;
    while (j < n) { const c = xml[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; j++; }
    let body = xml.slice(lt + 1, j); const selfClose = body.endsWith('/'); if (selfClose) body = body.slice(0, -1);
    const m = body.match(/^([^\s/>]+)/); const qname = m ? m[1] : '';
    const attrs = {}; body.slice(qname.length).replace(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g, (x, k, v, a, b) => { attrs[k] = decode(a !== undefined ? a : b); return x; });
    const el = { name: local(qname), qname, attrs, children: [], text: '' };
    stack[stack.length - 1].children.push(el);
    if (!selfClose) stack.push(el);
    i = j + 1;
  }
  return root;
}
/* helpers */
const kids = (el, name) => (el && el.children || []).filter(c => !name || c.name === name);
const kid = (el, name) => (el && el.children || []).find(c => c.name === name) || null;
const text = (el, name) => { const c = name ? kid(el, name) : el; if (!c) return ''; if (c.attrs && (c.attrs['i:nil'] === 'true' || c.attrs.nil === 'true')) return ''; return (c.text || '').trim(); };
const attr = (el, name) => { if (!el) return ''; for (const [k, v] of Object.entries(el.attrs || {})) if (local(k) === name) return v; return ''; };
function find(el, name) { if (!el) return null; for (const c of el.children || []) { if (c.name === name) return c; const f = find(c, name); if (f) return f; } return null; }
module.exports = { parse, kids, kid, text, attr, find, decode };
