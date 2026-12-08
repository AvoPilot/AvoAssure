'use strict';
/* Reads .xlsx workbooks (sheets → rows of cell text). Formulas are returned as text starting with "=",
   so RSAT's evaluated-at-run-time formulas survive the conversion and can be judged. */
const zipLib = () => (typeof window !== 'undefined' && window.JSZip) ? window.JSZip : require('../vendor/jszip.min.js');
const X = require('./xml');

const colIndex = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return 0; let n = 0; for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
const flat = el => { if (!el) return ''; if (el.name === 't') return el.text || ''; return (el.children || []).map(flat).join(''); };

async function readWorkbook(buf) {
  const JSZip = zipLib(); if (!JSZip) throw new Error('The zip library isn’t loaded.'); const zip = await JSZip.loadAsync(buf);
  const read = async p => { const f = zip.file(p); return f ? f.async('string') : null; };
  const shared = [];
  const ss = await read('xl/sharedStrings.xml');
  if (ss) for (const si of X.kids(X.find(X.parse(ss), 'sst'), 'si')) shared.push(flat(si));
  const wb = X.parse(await read('xl/workbook.xml') || '<workbook/>');
  const rels = X.parse(await read('xl/_rels/workbook.xml.rels') || '<Relationships/>');
  const relMap = {}; for (const r of X.kids(X.find(rels, 'Relationships'), 'Relationship')) relMap[r.attrs.Id] = r.attrs.Target;
  const definedNames = {};
  const dn = X.find(wb, 'definedNames'); if (dn) for (const d of X.kids(dn, 'definedName')) definedNames[d.attrs.name] = d.text;
  const sheets = [];
  for (const s of X.kids(X.find(wb, 'sheets'), 'sheet')) {
    const rid = X.attr(s, 'id'); let target = relMap[rid] || ''; target = target.replace(/^\/?xl\//, '').replace(/^\//, '');
    const xml = await read('xl/' + target); if (!xml) continue;
    const rows = [];
    for (const r of X.kids(X.find(X.parse(xml), 'sheetData'), 'row')) {
      const ri = parseInt(r.attrs.r, 10) - 1; const row = [];
      for (const c of X.kids(r, 'c')) {
        const ci = colIndex(c.attrs.r); const t = c.attrs.t; const f = X.kid(c, 'f'); const v = X.kid(c, 'v');
        let val = '';
        if (t === 's') val = shared[parseInt(v ? v.text : '0', 10)] || '';
        else if (t === 'inlineStr') val = flat(X.kid(c, 'is'));
        else if (t === 'b') val = v && v.text === '1' ? 'TRUE' : 'FALSE';
        else val = v ? v.text : '';
        if (f && f.text) val = '=' + X.decode(f.text);
        row[ci] = String(val);
      }
      rows[Number.isFinite(ri) ? ri : rows.length] = row;
    }
    sheets.push({ name: s.attrs.name, rows: Array.from(rows, r => Array.from(r || [], x => x === undefined ? '' : x)) });
  }
  return { sheets, definedNames };
}
module.exports = { readWorkbook };
