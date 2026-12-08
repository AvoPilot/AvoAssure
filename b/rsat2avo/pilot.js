'use strict';
/* Pilot: the same suite on RSAT and on Avo Assure, side by side.
   RSAT results: Azure DevOps test runs (via ado.planResults) or a CSV exported from them (test case id, outcome, duration).
   Avo results: results.json or junit.xml written by Avo Assure's command-line runner, or the Insights web report's JSON. */
const X = require('./xml'); const rd = f => require('fs').readFileSync(f, 'utf8'); const { page, esc, pill } = require('./report');

const ids = name => [...String(name || '').matchAll(/RSAT\s+(\d+)/gi)].map(m => m[1]);
function readAvo(file) { return parseAvo(rd(file)); }
function parseAvo(t) {
  const out = {};
  const put = (name, passed, ms, reason) => { const k = ids(name).pop(); if (!k) return; const prev = out[k]; if (prev && prev.passed === false) return; out[k] = { name, passed, ms, reason: reason || '' }; };
  if (/^\s*</.test(t)) { for (const tc of (function all(e, a = []) { for (const c of e.children || []) { if (c.name === 'testcase') a.push(c); all(c, a); } return a; })(X.parse(t))) { const f = X.kid(tc, 'failure') || X.kid(tc, 'error'); put(tc.attrs.name, !f, Math.round(parseFloat(tc.attrs.time || '0') * 1000), f ? (f.attrs.message || X.text(f)) : ''); } }
  else { const j = JSON.parse(t); for (const job of j.jobs || []) { const r = job.result || {}; const f = (r.steps || []).find(s => !s.ok && !s.skipped); put(job.name, job.state === 'passed', r.endedAt && r.startedAt ? r.endedAt - r.startedAt : 0, f ? `${f.label || ''}: ${f.reason || ''}` : (job.error || '')); } }
  return out;
}
function readRsatCsv(file) { return parseRsatCsv(rd(file)); }
function parseRsatCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean); const h = lines[0].toLowerCase().split(',').map(s => s.trim().replace(/^"|"$/g, ''));
  const ci = re => h.findIndex(x => re.test(x)); const cId = ci(/test ?case( id)?|^id$/), cOut = ci(/outcome|result/), cDur = ci(/duration/), cErr = ci(/error|message/);
  const out = {}; for (const l of lines.slice(1)) { const c = l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(s => s.trim().replace(/^"|"$/g, '')); const id = (c[cId] || '').replace(/\D/g, ''); if (!id) continue;
    const dur = cDur >= 0 ? c[cDur] : ''; const ms = /:/.test(dur) ? dur.split(':').reduce((a, b) => a * 60 + parseFloat(b), 0) * 1000 : parseFloat(dur || '0') * (/ms/i.test(h[cDur] || '') ? 1 : 1000);
    out[id] = { id, outcome: c[cOut] || '', durationMs: Math.round(ms) || 0, error: cErr >= 0 ? c[cErr] : '' }; }
  return out;
}
function compare(pack, suiteName, rsat, avo) {
  const suite = pack.suites.find(s => s.name === suiteName) || pack.suites[0];
  const byKey = new Map(pack.cases.map(c => [c.key, c]));
  const rows = suite.cases.map(k => { const c = byKey.get(k); const id = String(c.adoId); const r = rsat[id]; const a = avo[id];
    const rp = r ? /^pass/i.test(r.outcome) : null; const ap = a ? a.passed : null;
    const verdict = rp === null || ap === null ? 'missing' : rp === ap ? (rp ? 'same-pass' : 'same-fail') : ap ? 'avo-only-pass' : 'avo-only-fail';
    return { id, title: c.title, readiness: c.status, rsat: r, avo: a, verdict }; });
  const n = v => rows.filter(r => r.verdict === v).length;
  return { suite: suite.name, rows, agree: n('same-pass') + n('same-fail'), differ: n('avo-only-pass') + n('avo-only-fail'), missing: n('missing'),
    rsatMs: rows.reduce((t, r) => t + (r.rsat ? r.rsat.durationMs : 0), 0), avoMs: rows.reduce((t, r) => t + (r.avo ? r.avo.ms : 0), 0) };
}
const dur = ms => ms >= 60000 ? `${Math.floor(ms / 60000)}m ${Math.round(ms % 60000 / 1000)}s` : `${Math.round(ms / 1000)}s`;
const VERD = { 'same-pass': ['Both passed', 'pass'], 'same-fail': ['Both failed', 'fail'], 'avo-only-pass': ['Avo passed, RSAT failed', 'check'], 'avo-only-fail': ['Avo failed, RSAT passed', 'attention'], missing: ['Not run on both', 'none'] };
function pilotHTML(C, meta) {
  const ok = C.differ === 0 && C.missing === 0;
  return page('Pilot: RSAT and Avo Assure side by side', `Suite “${esc(C.suite)}” · ${esc(meta.when)}${meta.sample ? ' · RSAT results are a sample file, not a live run' : ''}`, `
  <div class="tiles"><div class="tile ${C.differ ? 'attention' : 'ok'}"><b>${C.agree} / ${C.rows.length}</b><small>same outcome</small></div><div class="tile ${C.differ ? 'attention' : ''}"><b>${C.differ}</b><small>different outcome</small></div><div class="tile"><b>${C.missing}</b><small>not run on both</small></div><div class="tile"><b>${dur(C.rsatMs)}</b><small>RSAT total time</small></div><div class="tile"><b>${dur(C.avoMs)}</b><small>Avo Assure total time</small></div></div>
  <section><h2>${ok ? 'The pilot suite behaves the same on both' : 'Differences to resolve before switching this suite'}</h2><p class="lead">${ok ? 'Every test case has the same outcome in RSAT and Avo Assure. This suite can move to Avo Assure.' : 'Look at each difference: an Avo failure on a “check once” step usually means a locator to adjust once; an RSAT failure that Avo passes may be a flaky RSAT run or a data change between the runs.'}</p>
   <table><tr><th>Test case</th><th>Readiness</th><th>RSAT</th><th>Avo Assure</th><th>Result</th></tr>${C.rows.map(r => `<tr><td><b>${esc(r.id)}</b> ${esc(r.title)}</td><td>${pill(r.readiness)}</td>
    <td>${r.rsat ? `<span class="pill ${/^pass/i.test(r.rsat.outcome) ? 'pass' : 'fail'}">${esc(r.rsat.outcome)}</span> <span class="faint sm">${dur(r.rsat.durationMs)}</span>${r.rsat.error ? `<div class="sm">${esc(r.rsat.error)}</div>` : ''}` : '<span class="pill none">no result</span>'}</td>
    <td>${r.avo ? `<span class="pill ${r.avo.passed ? 'pass' : 'fail'}">${r.avo.passed ? 'Passed' : 'Failed'}</span> <span class="faint sm">${dur(r.avo.ms)}</span>${r.avo.reason ? `<div class="sm">${esc(r.avo.reason)}</div>` : ''}` : '<span class="pill none">no result</span>'}</td>
    <td><span class="pill ${VERD[r.verdict][1]}">${VERD[r.verdict][0]}</span></td></tr>`).join('')}</table></section>
  <section><h2>How this was compared</h2><p class="faint sm">RSAT: ${esc(meta.rsatSource)}. Avo Assure: ${esc(meta.avoSource)}. Test cases are matched by their Azure DevOps ID (Avo test cases imported from RSAT carry “RSAT &lt;id&gt;” in their name).</p></section>`);
}
module.exports = { readAvo, readRsatCsv, parseAvo, parseRsatCsv, compare, pilotHTML };
