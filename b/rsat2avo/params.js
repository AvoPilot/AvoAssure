'use strict';
/* RSAT parameter workbook (RSAT 2.x format):
   General          – "Field Name | Value" rows (Test Case ID, Recording Name, Playback Order, Company, Test User, …)
                      and a "Saved variables" table of {{…_Copy}} names
   TestCaseSteps    – "Step | Action | Field Name | Value [| Operator]"
   MessageValidation– "Messages | Operator"
   CustomParameters – optional named cells (RSAT 2.2+)
   Files without TestCaseSteps are the pre-2.0 format: RSAT's own "Upgrade parameter files" must run first. */
const { readWorkbook } = require('./xlsx');
const norm = s => String(s || '').trim();
const low = s => norm(s).toLowerCase();

function headerRow(rows, want) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) { const r = (rows[i] || []).map(low); if (want.every(w => r.some(c => w.test(c)))) return i; }
  return -1;
}
function readGeneral(sheet) {
  const g = {}; const saved = []; if (!sheet) return { general: g, saved };
  let inSaved = false;
  for (const r of sheet.rows) {
    const a = norm(r[0]), b = norm(r[1]);
    if (/^saved variables$/i.test(a)) { inSaved = true; continue; }
    if (inSaved) { const v = [a, b].find(x => /^\{\{.+\}\}$/.test(x)); if (v) saved.push(v); else if (a && !/^name$/i.test(a)) inSaved = false; continue; }
    if (a && !/^(general|field name)$/i.test(a)) g[a] = b;
  }
  const pick = (...keys) => { for (const k of keys) for (const [kk, v] of Object.entries(g)) if (low(kk) === low(k)) return v; return ''; };
  return { general: { testCaseId: pick('Test Case ID', 'Test case'), recordingName: pick('Recording Name'), playbackOrder: pick('Playback Order'), company: pick('Company'),
    testUser: pick('Test User'), abortOnFailure: pick('Abort test suite execution on failure'), failOnWarning: pick('Fail on warning message in the Infolog'),
    productVersion: pick('Product version'), all: g }, saved };
}
function readSteps(sheet) {
  if (!sheet) return [];
  const h = headerRow(sheet.rows, [/^step$/, /^(action|description)$/]); if (h < 0) return [];
  const hdr = sheet.rows[h].map(low);
  const ix = re => hdr.findIndex(c => re.test(c));
  const cStep = ix(/^step$/), cAct = ix(/^(action|description)$/), cField = ix(/^(field name|variable|field)$/), cVal = ix(/^value$/), cOp = ix(/^operator$/);
  const out = [];
  for (let i = h + 1; i < sheet.rows.length; i++) {
    const r = sheet.rows[i] || []; const step = norm(r[cStep]); const action = norm(r[cAct]);
    if (!step && !action) continue;
    out.push({ row: i + 1, step: parseInt(step, 10) || null, action, field: cField >= 0 ? norm(r[cField]) : '', value: cVal >= 0 ? norm(r[cVal]) : '', operator: cOp >= 0 ? norm(r[cOp]) : '' });
  }
  return out;
}
function readMessages(sheet) {
  if (!sheet) return [];
  const h = headerRow(sheet.rows, [/^messages?$/]); if (h < 0) return [];
  const hdr = sheet.rows[h].map(low); const cMsg = hdr.findIndex(c => /^messages?$/.test(c)); const cOp = hdr.findIndex(c => /^operator$/.test(c)); const cType = hdr.findIndex(c => /type/.test(c));
  const out = []; for (let i = h + 1; i < sheet.rows.length; i++) { const r = sheet.rows[i] || []; const m = norm(r[cMsg]); if (m) out.push({ text: m, operator: norm(r[cOp]) || 'Equals', type: cType >= 0 ? norm(r[cType]) : '' }); }
  return out;
}
async function readParams(buf, fileName) {
  const wb = await readWorkbook(buf);
  const by = n => wb.sheets.find(s => low(s.name) === low(n));
  const steps = by('TestCaseSteps');
  if (!steps) return { format: 'legacy', fileName, sheets: wb.sheets.map(s => s.name), general: {}, saved: [], steps: [], messages: [], custom: {} };
  const { general, saved } = readGeneral(by('General'));
  const custom = {}; const cp = by('CustomParameters'); if (cp) for (const r of cp.rows) if (norm(r[0])) custom[norm(r[0])] = norm(r[1]);
  return { format: 'rsat2', fileName, sheets: wb.sheets.map(s => s.name), general, saved, steps: readSteps(steps), messages: readMessages(by('MessageValidation')), custom, definedNames: wb.definedNames };
}
module.exports = { readParams };
