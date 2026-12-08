'use strict';
/* Self-contained HTML reports (no scripts, no web fonts): profile, readiness and pilot. */
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const LBL = { ok: 'Ready', check: 'Check once', attention: 'Needs attention' };
const pill = l => `<span class="pill ${l}">${LBL[l] || esc(l)}</span>`;
const CSS = `:root{--ink:#141B3D;--ink2:#4B5072;--ink3:#757A99;--line:#E4E4F0;--bg:#F6F6FC;--acc:#673ECC;--accs:#F3F0FC;--ok:#2F6E35;--okb:#E5F2E3;--chk:#8A6A00;--chkb:#FAF2D3;--att:#B42318;--attb:#FBE9E7}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif}
header{background:linear-gradient(120deg,#673ECC,#5B3BC0 50%,#35B1E7 140%);color:#fff;padding:28px 32px}header h1{margin:0;font-size:24px}header p{margin:4px 0 0;opacity:.9}
main{max-width:1180px;margin:0 auto;padding:24px 32px 48px}section{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin:0 0 16px}
h2{font-size:16px;margin:0 0 10px}h3{font-size:14px;margin:14px 0 6px}.lead{font-size:15px;margin:0 0 8px}.faint{color:var(--ink3)}.sm{font-size:12px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 16px}.tile{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px}.tile b{display:block;font-size:24px}.tile small{color:var(--ink3)}
.tile.ok b{color:var(--ok)}.tile.check b{color:var(--chk)}.tile.attention b{color:var(--att)}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink3);font-weight:600}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.pill{display:inline-block;border-radius:999px;padding:1px 9px;font-size:12px;font-weight:600;white-space:nowrap}.pill.ok{background:var(--okb);color:var(--ok)}.pill.check{background:var(--chkb);color:var(--chk)}.pill.attention{background:var(--attb);color:var(--att)}
.pill.pass{background:var(--okb);color:var(--ok)}.pill.fail{background:var(--attb);color:var(--att)}.pill.none{background:#EEE;color:#555}
.bar{display:flex;height:12px;border-radius:6px;overflow:hidden;background:#EEE;margin:6px 0 4px}.bar i{display:block}.bar .ok{background:#4CAF50}.bar .check{background:#E3B341}.bar .attention{background:#D9534F}
.mini{display:inline-block;height:8px;border-radius:4px;background:var(--acc);vertical-align:middle}code{font:12px Consolas,monospace;background:var(--accs);padding:1px 5px;border-radius:4px}
details{border-top:1px solid var(--line)}details>summary{cursor:pointer;padding:9px 4px;list-style:none;display:flex;gap:10px;align-items:center}details>summary::-webkit-details-marker{display:none}details[open]>summary{background:var(--accs)}
.steps td{font-size:13px}.issue{margin:3px 0}.issue.attention::before{content:"● ";color:var(--att)}.issue.check::before{content:"● ";color:#C9A227}.grow{flex:1}
.callout{border-left:4px solid var(--acc);background:var(--accs);padding:10px 14px;border-radius:8px;margin:8px 0}@media print{header{-webkit-print-color-adjust:exact;print-color-adjust:exact}details{break-inside:avoid}}`;
const page = (title, sub, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><header><h1>${esc(title)}</h1><p>${sub}</p></header><main>${body}</main></body></html>`;
const bar = (ok, check, att) => { const t = ok + check + att || 1; return `<div class="bar"><i class="ok" style="width:${100 * ok / t}%"></i><i class="check" style="width:${100 * check / t}%"></i><i class="attention" style="width:${100 * att / t}%"></i></div>`; };
const tile = (v, l, cls) => `<div class="tile ${cls || ''}"><b>${v}</b><small>${l}</small></div>`;

function profileHTML(P, meta) {
  const R = P.readiness; const top = P.patterns.slice(0, 25); const max = top[0] ? top[0].count : 1;
  const tbl = (rows, cols) => `<table><tr>${cols.map(c => `<th${c[2] ? ' style="text-align:right"' : ''}>${c[0]}</th>`).join('')}</tr>${rows.map(r => `<tr>${cols.map(c => `<td${c[2] ? ' class="n"' : ''}>${c[1](r)}</td>`).join('')}</tr>`).join('')}</table>`;
  return page('RSAT corpus profile', `${esc(meta.input)} · ${esc(meta.when)}`, `
  <div class="tiles">${tile(P.cases, 'test cases')}${tile(P.derived, 'derived test cases')}${tile(P.actions, 'recorded actions')}${tile(P.avgActions, 'actions per recording')}${tile(P.suites, 'suites')}${tile(P.chaining.producers + ' → ' + P.chaining.consumers, 'chained (save → use)')}</div>
  <section><h2>Readiness forecast</h2><p class="lead">${R.ready} of ${R.cases} test cases convert as ready, ${R.check} need a check in the first run and ${R.attention} need a person. ${pct(R.stepsReady, R.steps)}% of steps convert without any check.</p>
   ${bar(R.ready, R.check, R.attention)}<p class="faint sm">${pill('ok')} ${R.ready} &nbsp; ${pill('check')} ${R.check} &nbsp; ${pill('attention')} ${R.attention}</p></section>
  <section><h2>Rules to add: recorded actions with no mapping yet</h2>${P.worklist.length ? `<p class="lead">${P.worklist.length} pattern${P.worklist.length > 1 ? 's have' : ' has'} no conversion rule. Each rule added to rsat2avo fixes every test case that uses it. Sorted by test cases affected.</p>
   ${tbl(P.worklist.slice(0, 20), [['Pattern', r => `<code>${esc(r.key)}</code>`], ['Test cases', r => r.cases, 1], ['Steps', r => r.count, 1]])}` : '<p class="lead">Every recorded action in this corpus has a conversion rule.</p>'}</section>
  <section><h2>Fixes in particular test cases</h2>${P.fixes.length ? `<p class="lead">These come from how a test was recorded or parameterised, not from missing rules. The test owner decides the value or the check; RSAT’s own best practices recommend the same changes.</p>
   ${tbl(P.fixes, [['Problem', r => esc(r.key)], ['Test cases', r => r.cases.length, 1], ['Which', r => r.cases.map(esc).join(', ')]])}` : '<p class="lead">No test case needs a data or recording fix.</p>'}</section>
  <section><h2>Action patterns</h2><p class="lead">The top ${P.top80} pattern${P.top80 === 1 ? '' : 's'} cover 80% of all recorded actions.</p>
   ${tbl(top, [['Pattern', r => `<code>${esc(r.key)}</code>`], ['Steps', r => `<span class="mini" style="width:${Math.max(4, 120 * r.count / max)}px"></span> ${r.count}`], ['Test cases', r => r.cases, 1], ['Cumulative', r => r.cumulative + '%', 1], ['Maps as', r => pill(r.level)]])}</section>
  <section><h2>Controls, forms and menu items</h2><h3>Control types</h3>${tbl(P.controlTypes.slice(0, 15), [['Control type', r => esc(r.key)], ['Steps', r => r.count, 1], ['Test cases', r => r.cases, 1]])}
   <h3>Forms</h3>${tbl(P.forms.slice(0, 15), [['Form', r => `<code>${esc(r.key)}</code>`], ['Steps', r => r.count, 1], ['Test cases', r => r.cases, 1]])}
   <h3>Menu items</h3>${tbl(P.menuItems.slice(0, 15), [['Menu item', r => `<code>${esc(r.key)}</code>`], ['Used', r => r.count, 1], ['Test cases', r => r.cases, 1]])}</section>
  <section><h2>Chaining, validation and data</h2><table>
   <tr><td>Test cases that save a value for later (Task Recorder Copy)</td><td class="n">${P.chaining.producers}</td></tr><tr><td>Test cases that use a saved value</td><td class="n">${P.chaining.consumers}</td></tr><tr><td>Saved variables</td><td class="n">${P.chaining.variables}</td></tr>
   <tr><td>Validation steps</td><td class="n">${P.validation.steps}</td></tr><tr><td>Validations with an operator other than “equals”</td><td class="n">${P.validation.nonEqualOperators}</td></tr><tr><td>Message (Infolog) checks</td><td class="n">${P.validation.messageChecks}</td></tr>
   <tr><td>Parameter cells</td><td class="n">${P.data.parameterCells}</td></tr><tr><td>Excel formulas in parameters</td><td class="n">${P.data.formulas}</td></tr><tr><td>Empty parameter cells</td><td class="n">${P.data.empty}</td></tr>
   <tr><td>Test users</td><td>${P.data.testUsers.map(esc).join(', ') || '–'}</td></tr><tr><td>Companies</td><td>${P.data.companies.map(esc).join(', ') || '–'}</td></tr>
   <tr><td>Parameter files in the pre-2.0 format (upgrade in RSAT first)</td><td class="n">${P.legacyParams}</td></tr><tr><td>Recordings without a parameter file</td><td class="n">${P.noParams}</td></tr><tr><td>Parameter files without a recording</td><td class="n">${P.noRecording}</td></tr></table>
   ${P.problems.length ? `<h3>Files that couldn’t be read</h3><table>${P.problems.map(p => `<tr><td><code>${esc(p.file)}</code></td><td>${esc(p.error)}</td></tr>`).join('')}</table>` : ''}</section>`);
}

function readinessHTML(K) {
  const S = K.summary; const by = new Map(K.cases.map(c => [c.key, c]));
  const caseBlock = c => `<details><summary>${pill(c.status)}<b>${esc(c.adoId || c.key)}</b><span class="grow">${esc(c.title)}${c.derivedFrom ? ` <span class="faint sm">derived from ${esc(c.derivedFrom.replace('ado:', ''))}</span>` : ''}</span><span class="faint sm">${c.issues.filter(i => i.level === 'attention').length} to fix · ${c.issues.filter(i => i.level === 'check').length} to check</span></summary>
    <div style="padding:6px 12px 14px">${c.issues.length ? c.issues.map(i => `<div class="issue ${i.level}">${i.step ? `<b>Step ${i.step}:</b> ` : ''}${esc(i.msg)}</div>`).join('') : '<div class="issue">Converts as is.</div>'}
    ${c.derivedFrom ? `<p class="faint sm">Runs the steps of ${esc(c.derivedFrom.replace('ado:', ''))} with its own data: ${Object.entries(c.data).map(([k, v]) => `${esc(k)} = <code>${esc(v)}</code>`).join(', ') || 'no data'}.</p>` : `<table class="steps"><tr><th>#</th><th>RSAT step</th><th>Avo Assure</th><th></th></tr>${c.groups.map(g => `<tr><td colspan="4"><b>${esc(g.name)}</b>${g.desc ? ` <span class="faint sm">${esc(g.desc)}</span>` : ''}</td></tr>` + g.steps.map(s => `<tr><td class="n">${s.n || ''}</td><td>${esc(s.action)}</td><td>${s.ir.map(x => `${esc(x.a)} ${x.el ? `<b>${esc(x.el.name)}</b>` : ''} ${x.col ? `<code>{${esc(x.col)}}</code>` : x.out ? `<code>→ {{${esc(x.out)}}}</code>` : x.val ? `<code>${esc(x.val)}</code>` : ''}`).join('<br>')}</td><td>${s.level === 'ok' ? '' : pill(s.level)}</td></tr>`).join('')).join('')}</table>`}</div></details>`;
  return page('RSAT to Avo Assure: readiness', `${S.cases} test cases · ${esc(K.generator)} · ${esc(K.createdAt.slice(0, 16).replace('T', ' '))}`, `
  <div class="tiles">${tile(S.ready, 'ready', 'ok')}${tile(S.check, 'check once', 'check')}${tile(S.attention, 'need attention', 'attention')}${tile(pct(S.stepsReady, S.steps) + '%', 'steps convert without a check')}${tile(Object.keys(K.outputs).length, 'saved variables → outputs')}</div>
  <section><h2>What the three results mean</h2><table><tr><td>${pill('ok')}</td><td>Converted with confidence. Runs in Avo Assure as it ran in RSAT.</td></tr><tr><td>${pill('check')}</td><td>Converted, but one or more steps depend on how the page behaves (filters, grid lines, closing a page). Watch the first run; Avo pauses and lets you record the step if it can’t continue.</td></tr><tr><td>${pill('attention')}</td><td>A person must decide something the recording doesn’t say: a value picked by position, an Excel formula, a check with “greater than”, an action with no rule yet. Avo marks these steps “Needs review”.</td></tr></table>
   <p class="faint sm">Execution-ready means: every element resolves, every step has data, sign-in is attached, the environment is set, chained values are saved before they’re used and preflight is green.</p></section>
  ${K.suites.map(s => { const cs = s.cases.map(k => by.get(k)).filter(Boolean); const n = st => cs.filter(c => c.status === st).length;
    return `<section><h2>${esc(s.name)}</h2><p class="faint sm">${cs.length} test cases, in RSAT playback order</p>${bar(n('ok'), n('check'), n('attention'))}${cs.map(caseBlock).join('')}</section>`; }).join('')}
  ${Object.keys(K.outputs).length ? `<section><h2>Saved variables</h2><table><tr><th>RSAT variable</th><th>Avo Assure output</th><th>Saved by</th><th>Used by</th></tr>${Object.entries(K.outputs).map(([r, a]) => `<tr><td><code>{{${esc(r)}}}</code></td><td><code>{{${esc(a)}}}</code></td><td>${K.cases.filter(c => c.makes.includes(a)).map(c => esc(c.adoId)).join(', ')}</td><td>${K.cases.filter(c => c.uses.includes(a)).map(c => esc(c.adoId)).join(', ')}</td></tr>`).join('')}</table></section>` : ''}`);
}
function readinessCSV(K) {
  const q = s => `"${String(s === undefined || s === null ? '' : s).replace(/"/g, '""')}"`;
  const rows = [['Test case', 'Title', 'Derived from', 'Result', 'Step', 'Level', 'What to do']];
  for (const c of K.cases) { if (!c.issues.length) rows.push([c.adoId, c.title, c.derivedFrom || '', LBL[c.status], '', '', 'Nothing']); for (const i of c.issues) rows.push([c.adoId, c.title, c.derivedFrom || '', LBL[c.status], i.step || '', LBL[i.level], i.msg]); }
  return '﻿' + rows.map(r => r.map(q).join(',')).join('\r\n');
}
module.exports = { page, esc, pill, profileHTML, readinessHTML, readinessCSV, CSS };
