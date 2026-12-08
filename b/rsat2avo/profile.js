'use strict';
/* What is in an RSAT corpus, and which mapping rules matter most. */
const { classify } = require('./recording');

function profile(corpus, pack) {
  const own = corpus.cases.filter(c => c.recording && !c.derivedFrom);
  const P = { cases: corpus.cases.length, recordings: corpus.files.recordings, paramFiles: corpus.files.params, suites: corpus.suites.length,
    derived: corpus.cases.filter(c => c.derivedFrom).length, legacyParams: corpus.cases.filter(c => c.params && c.params.format === 'legacy').length,
    noParams: corpus.cases.filter(c => c.recording && !c.params).length, noRecording: corpus.cases.filter(c => !c.recording).length, problems: corpus.problems };
  const actions = own.flatMap(c => c.recording.actions.map(a => ({ a, c })));
  P.actions = actions.length; P.avgActions = own.length ? Math.round(actions.length / own.length) : 0;
  const tally = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (!k) continue; const e = m.get(k) || { key: k, count: 0, cases: new Set(), example: x.a.desc || '', ids: new Set() }; e.count++; e.cases.add(x.c.key); e.ids.add(x.c.adoId); m.set(k, e); } return [...m.values()].map(e => ({ key: e.key, count: e.count, cases: e.cases.size, example: e.example, ids: [...e.ids].filter(Boolean) })).sort((a, b) => b.count - a.count); };
  P.kinds = tally(actions, x => classify(x.a));
  P.controlTypes = tally(actions.filter(x => x.a.ctlType), x => x.a.ctlType);
  P.forms = tally(actions.filter(x => x.a.form), x => x.a.form);
  P.menuItems = tally(actions.filter(x => x.a.menuItem), x => x.a.menuItem);
  /* patterns with their mapping result from the converter */
  const lv = new Map(); for (const c of pack.cases.filter(c => !c.derivedFrom)) for (const p of c.patterns || []) { const e = lv.get(p.key) || { ok: 0, check: 0, attention: 0 }; e[p.level]++; lv.set(p.key, e); }
  const pats = tally(actions, x => `${x.a.type.replace('UserAction', '')}${x.a.command ? ':' + x.a.command : x.a.uat ? ':' + x.a.uat : ''}${x.a.ctlType ? ' · ' + x.a.ctlType : ''}`)
    .map(p => { const e = lv.get(p.key) || {}; const lvl = e.attention ? 'attention' : e.check ? 'check' : 'ok'; return { ...p, level: lvl, split: e }; });
  P.patterns = pats; let run = 0; P.patterns.forEach(p => { run += p.count; p.cumulative = Math.round(100 * run / Math.max(1, actions.length)); });
  P.top80 = P.patterns.findIndex(p => p.cumulative >= 80) + 1;
  P.worklist = pats.filter(p => p.level === 'attention').sort((a, b) => b.cases - a.cases || b.count - a.count);
  /* problems in particular test cases (not missing rules): who fixes them is the test owner */
  const cat = i => /position/.test(i.msg) ? 'Picked by position in a list' : /formula/i.test(i.msg) ? 'Excel formula in a parameter' : /operator/.test(i.msg) ? 'A check that uses “greater than”, “less than” or “not equal”' : /no test case in this migration saves|doesn’t run before it/.test(i.msg) ? 'Uses a saved value that isn’t saved first' : /pre-2\.0/.test(i.msg) ? 'Parameter file in RSAT’s old format (upgrade it in RSAT)' : /No Task Recorder recording/.test(i.msg) ? 'No recording' : null;
  const fx = new Map(); for (const c of pack.cases) for (const i of c.issues) { if (i.level !== 'attention' || i.cause === 'rule') continue; const k = cat(i); if (!k) continue; const e = fx.get(k) || { key: k, count: 0, cases: new Set() }; e.count++; e.cases.add(c.adoId); fx.set(k, e); }
  P.fixes = [...fx.values()].map(e => ({ key: e.key, count: e.count, cases: [...e.cases] })).sort((a, b) => b.cases.length - a.cases.length);
  /* chaining, validation, data */
  const copies = own.filter(c => c.recording.actions.some(a => classify(a) === 'copy'));
  const usesVar = corpus.cases.filter(c => c.params && c.params.steps.some(s => /\{\{.+\}\}/.test(s.value)) || (c.params && c.params.messages.some(m => /\{\{.+\}\}/.test(m.text))));
  P.chaining = { producers: copies.length, consumers: usesVar.length, variables: Object.keys(pack.outputs).length };
  const vals = actions.filter(x => classify(x.a) === 'validate');
  const opRows = corpus.cases.flatMap(c => (c.params ? c.params.steps : []).filter(s => s.operator && !/^(=|equals?)$/i.test(s.operator)));
  P.validation = { steps: vals.length, nonEqualOperators: opRows.length, messageChecks: corpus.cases.reduce((n, c) => n + (c.params ? c.params.messages.length : 0), 0) };
  const cells = corpus.cases.flatMap(c => c.params ? c.params.steps.filter(s => s.field) : []);
  P.data = { parameterCells: cells.length, formulas: cells.filter(s => /^'?=/.test(s.value)).length, empty: cells.filter(s => s.value === '').length,
    testUsers: [...new Set(corpus.cases.map(c => c.params && c.params.general.testUser).filter(Boolean))], companies: [...new Set(corpus.cases.map(c => c.params && c.params.general.company).filter(Boolean))] };
  P.readiness = pack.summary;
  return P;
}
module.exports = { profile };
