'use strict';
/* RSAT test case (recording + parameter file) → Avo Assure test case, with a readiness grade per step.
   Deterministic rules only: the same input always gives the same output. */
const { classify } = require('./recording');

const LEVEL = { ok: 0, check: 1, attention: 2 };
const worst = (a, b) => (LEVEL[b] > LEVEL[a] ? b : a);
const clean = s => String(s || '').replace(/\{\{[^}]+\}\}/g, '').toLowerCase().replace(/["'“”‘’.,:;()]/g, '').replace(/\s+/g, ' ').trim();
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const q = s => JSON.stringify(s);

/* control type → Avo element type */
function elType(ct, cmd) {
  const t = (ct || '').toLowerCase();
  if (/appbartab|^tab|tabpage|pivot/.test(t) || cmd === 'TabShown') return 'tab';
  if (/checkbox|toggle/.test(t)) return 'checkbox';
  if (/combobox|enum|radio|listbox/.test(t)) return 'dropdown';
  if (/referencegroup|segmentedentry|lookup/.test(t)) return 'lookup';
  if (/real|integer|int64|decimal/.test(t)) return 'number';
  if (/date|time|string|input|text|guid/.test(t)) return 'textbox';
  if (/button|menuitem|dropdialog|commandbutton|hyperlink/.test(t)) return 'button';
  return 'button';
}
/* stable D365 locator from the control name, with the label as fallback at run time */
function exprFor(ctl, type) {
  if (!ctl || /^(Grid|LookupGrid|SystemDefinedFilterManager)$/.test(ctl)) return '';
  const c = ctl.replace(/"/g, '');
  if (['textbox', 'number', 'lookup', 'dropdown'].includes(type)) return `page.locator(${q(`[data-dyn-controlname="${c}"] input, input[name="${c}"]`)}).first()`;
  if (type === 'checkbox') return `page.locator(${q(`[data-dyn-controlname="${c}"] [role="checkbox"], [data-dyn-controlname="${c}"] input[type="checkbox"]`)}).first()`;
  return `page.locator(${q(`[data-dyn-controlname="${c}"]`)}).first()`;
}
const el = (a, name, type) => { const t = type || elType(a.ctlType, a.command); return { name: cap(name || a.label || a.ctl || 'Control'), type: t, ctl: a.ctl || '', expr: exprFor(a.ctl, t), screen: a.form || 'Application', section: a.group || '' }; };
const navPath = a => { const m = /^Go to (.+?)\.?$/i.exec(a.desc || ''); return m ? m[1].replace(/\s*&gt;\s*/g, ' > ') : [...a.navPath.filter(x => !/^mainmenu$/i.test(x)), a.menuItem].join(' > '); };

/* align the parameter rows to recorded actions: same order, same action text (RSAT writes the recording’s description there) */
function align(actions, steps) {
  const map = new Map(); let p = 0; const unmatched = [];
  for (const s of steps) {
    const want = clean(s.action); if (!want) continue;
    let hit = -1;
    for (let k = p; k < actions.length; k++) { if (clean(actions[k].desc) === want) { hit = k; break; } }
    if (hit < 0 && s.field) for (let k = p; k < actions.length; k++) { const l = clean(actions[k].label); if (l && (clean(s.field) === l || clean(s.field) === 'validate ' + l)) { hit = k; break; } }
    if (hit < 0) { if (s.field || s.value) unmatched.push(s); continue; }
    map.set(actions[hit], s); p = hit + 1;
  }
  return { map, unmatched };
}

/* a parameter value → Avo value. {{RSAT_var}} → {{Avo output}}; '=CONCAT("PR",{{x}}) → "PR{{x}}"; other formulas need a person */
function value(raw, ctx) {
  let v = String(raw === undefined ? '' : raw);
  if (v.startsWith("'=")) v = v.slice(1);
  const swap = s => s.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, n) => `{{${ctx.outName(n)}}}`);
  if (v.startsWith('=')) {
    const body = v.slice(1).trim();
    const m = /^CONCAT(?:ENATE)?\((.*)\)$/i.exec(body);
    const parts = m ? m[1].split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/) : body.split(/&(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    const simple = parts.every(x => /^\s*("([^"]|"")*"|\{\{[^}]+\}\}|"\{\{[^}]+\}\}")\s*$/.test(x));
    if (parts.length > 1 || m) { if (simple) return { val: swap(parts.map(x => x.trim().replace(/^"|"$/g, '').replace(/""/g, '"')).join('')), formula: v }; }
    return { val: swap(v), attention: `Excel formula “${v.slice(0, 80)}” has no equivalent in Avo Assure. Work out the value or add a step that computes it.` };
  }
  return { val: swap(v) };
}

function convertCase(tc, ctx) {
  const rec = tc.recording; const P = tc.params || { steps: [], messages: [], general: {}, format: 'none', saved: [] };
  const issues = []; const issue = (level, msg, a, cause) => issues.push({ level, msg, step: a ? a.seq : null, rsat: a ? a.desc : '', cause: cause || (a ? 'rule' : 'setup') });
  if (!rec) return { key: tc.key, adoId: tc.adoId, title: tc.title, status: 'attention', issues: [{ level: 'attention', msg: 'No Task Recorder recording found for this test case.' }], groups: [], data: {} };
  if (P.format === 'legacy') issue('attention', 'The parameter file is in the pre-2.0 format. In RSAT, run Generate › Upgrade parameter files, then convert again.');
  if (P.format === 'none') issue('check', 'No parameter file: the values recorded in Task Recorder are used.');
  const { map, unmatched } = align(rec.actions, P.steps || []);
  unmatched.forEach(s => issue('check', `Parameter row ${s.row} (“${s.action.slice(0, 60)}”${s.value ? ` = ${s.value}` : ''}) doesn’t match a recorded step, so it isn’t used.`));
  const groups = []; let g = null; const data = {}; const uses = new Set(), makes = new Set(); const patterns = [];
  const group = name => { if (!g || g.name !== name) { g = { name: name || rec.name, desc: '', steps: [] }; groups.push(g); } return g; };
  const col = (label, v) => { let n = cap(label || 'Value'); let i = 2; while (data[n] !== undefined && data[n] !== v) n = `${cap(label)} (${i++})`; data[n] = v; return n; };
  const acts = rec.actions;
  for (let i = 0; i < acts.length; i++) {
    const a = acts[i]; const kind = classify(a); const row = map.get(a); const pk = `${a.type.replace('UserAction', '')}${a.command ? ':' + a.command : a.uat ? ':' + a.uat : ''}${a.ctlType ? ' · ' + a.ctlType : ''}`;
    let level = 'ok'; const out = []; let why = ''; let cause = 'rule';
    const G = group(a.subtask || a.group);
    const dataOf = (label, rec) => { const src = row ? (row.value !== '' ? row.value : rec) : rec; if (row && row.value === '' && rec) why = 'The parameter cell is empty, so the recorded value is used.'; const r = value(src, ctx); if (r.attention) { level = 'attention'; why = r.attention; cause = 'data'; }
      const refs = [...String(r.val).matchAll(/\{\{([^}]+)\}\}/g)].map(m => m[1]); refs.forEach(x => uses.add(x));
      if (refs.length || r.formula) return { val: r.val }; return { col: col(row && row.field ? row.field : label, r.val), example: r.val }; };
    switch (kind) {
      case 'navigate': out.push({ a: 'Navigate', val: `${navPath(a)} [mi=${a.menuItem}]` }); if (!a.menuItem) { level = 'attention'; why = 'The menu item name is missing.'; } break;
      case 'note': G.desc = (G.desc ? G.desc + ' ' : '') + (a.note || a.desc); break;
      case 'subtask': break;
      case 'input': {
        const t = elType(a.ctlType); const E = el(a, a.label, t === 'number' ? 'textbox' : t);
        if (t === 'checkbox') { const d = dataOf(a.label, a.value); const v = String(d.example !== undefined ? d.example : d.val).toLowerCase(); out.push({ a: 'Select', el: E, val: /^(true|yes|1|on|checked)$/.test(v) ? 'checked' : 'unchecked' }); }
        else { const d = dataOf(a.label, a.value); out.push({ a: t === 'lookup' || t === 'dropdown' ? 'Select' : 'Enter', el: E, ...d }); }
        if (a.list && a.row > 0) { level = worst(level, 'check'); why = why || `Grid line ${a.row + 1}: the locator points at the first matching line; check it in a first run.`; }
        if (!a.label) { level = worst(level, 'check'); why = why || 'The control has no label; it is found by its control name only.'; }
        break; }
      case 'validate': {
        const d = row ? row.value : a.value; const op = (row && row.operator) || '=';
        const r = value(d, ctx); out.push({ a: 'Verify', el: el(a, a.label, 'label'), val: r.val });
        if (r.attention) { level = 'attention'; why = r.attention; cause = 'data'; }
        if (!/^(=|equals?|is)$/i.test(op)) { level = 'attention'; cause = 'data'; why = `RSAT checks this value with the “${op}” operator; Avo Assure’s Verify checks that the value is shown. Decide how to check it.`; }
        else if (/^\d+\.\d*0{6,}$/.test(String(r.val))) { out[0].val = String(r.val).replace(/\.?0+$/, ''); level = worst(level, 'check'); why = 'The recorded number had trailing zeros; Avo checks the shortened value.'; }
        break; }
      case 'copy': {
        const fromRow = row && /\{\{([^}]+)\}\}/.exec(row.action + ' ' + row.value); const fromDesc = /\{\{([^}]+)\}\}/.exec(a.desc);
        const v = (fromRow && fromRow[1]) || (fromDesc && fromDesc[1]) || a.variable || `${rec.name.replace(/\W+/g, '')}_${a.form}_${a.ctl}_${a.seq}_Copy`;
        const label = a.label || (/^Note the value in the (.+?) field/i.exec(a.desc) || [])[1] || 'Value';
        const name = ctx.outName(v, label); makes.add(name); out.push({ a: 'Extract', el: el(a, label, 'label'), out: name }); break; }
      case 'command': {
        const c = a.command;
        if (/^(GetFilters|RequestPopup|ResolveChanges|SetFocus|ActivateControl|LayoutChanged|SelectionChanged|DataSourceRefresh)$/.test(c)) {
          if (c === 'RequestPopup') { const commit = acts.slice(i + 1, i + 8).find(x => x.ctl === a.ctl && (x.command === 'ResolveChanges' || x.type === 'PropertyUserAction'));
            const picked = acts.slice(i + 1, i + 8).find(x => x.inLookup && /ChangeSelectedIndex|SelectionPathChanged/.test(x.command));
            if (picked && !acts.slice(i + 1, i + 8).some(x => x.type === 'PropertyUserAction' && x.ctl === a.ctl)) {
              const tree = picked.command === 'SelectionPathChanged'; const pv = tree ? (picked.args[0] || '').split('\\').pop().replace(/\s*\([^)]*\)\s*$/, '') : '';
              if (tree && pv) { const d = dataOf(a.label, pv); out.push({ a: 'Select', el: el(a, a.label, 'lookup'), ...d }); level = 'check'; why = `Picked from a tree as “${picked.args[0]}”; Avo types “${pv}” into the lookup. Check it in a first run.`; }
              else { out.push({ a: 'Review', val: `Pick a value in “${a.label}”: RSAT picked line ${(parseInt(picked.args[0], 10) || 0) + 1} of the lookup list by position, not by value` }); level = 'attention'; cause = 'recording'; why = `“${a.label}” was picked by its position in the lookup list. Give the value to select (best practice in RSAT too).`; }
              void commit; }
          }
          break; }
        if (/^ApplyFiltersForTaskRecorder$|^ApplyFilters$/.test(c)) { let f = {}; try { f = (JSON.parse(a.args[0] || '[]')[0]) || {}; } catch (e) { }
          const label = (f.Capability && f.Capability.FieldLabel) || f.FieldName || 'Filter'; const raw = (f.Values || [])[0] || '';
          const d = dataOf(label, raw); out.push({ a: 'Enter', el: { name: `Filter ${label}`, type: 'textbox', ctl: '', expr: '', screen: a.form || 'Application', section: a.group }, ...d }, { a: 'Press', val: 'Enter' });
          level = 'check'; why = `Grid filter on “${label}” (operator ${f.Operator || 'is'}): Avo types into the list’s filter box. Check it in a first run.`; break; }
        if (c === 'ChangeSelectedIndexInCache' && !a.inLookup) { const prev = acts.slice(Math.max(0, i - 3), i).some(x => /ApplyFilters/.test(x.command)); const idx = parseInt(a.args[0], 10) || 0;
          if (prev || idx === 0) { out.push({ a: 'Click', el: { name: 'First line in the list', type: 'button', ctl: a.ctl, expr: `page.locator(${q(`[data-dyn-controlname="${a.ctl || 'Grid'}"] [role="row"]`)}).nth(1)`, screen: a.form, section: a.group } }); level = 'check'; why = 'Selects the first line of the filtered list. Check it in a first run.'; }
          else { out.push({ a: 'Review', val: `Select a line in the list: RSAT selected line ${idx + 1} by position` }); level = 'attention'; cause = 'recording'; why = `RSAT selected line ${idx + 1} of the list by position, which depends on the data. Filter the list to the record first (RSAT best practice), then select it.`; }
          break; }
        if (c === 'ChangeSelectedIndexInCache' && a.inLookup) break; /* handled with its RequestPopup */
        if (c === 'SelectionPathChanged' && a.inLookup) break;
        if (c === 'NavigationAction') { out.push({ a: 'Click', el: { name: 'Link in the selected line', type: 'link', ctl: a.ctl, expr: `page.locator(${q(`[data-dyn-controlname="${a.ctl || 'Grid'}"] [aria-selected="true"] a, [data-dyn-controlname="${a.ctl || 'Grid'}"] [role="row"] a`)}).first()`, screen: a.form, section: a.group } }); level = 'check'; why = 'Opens the record from the selected line. Check it in a first run.'; break; }
        if (c === 'Click' || c === 'Clicked' || c === 'TabShown' || c === 'PivotItemShown') { if (!a.label && !a.ctl) { out.push({ a: 'Review', val: a.desc }); level = 'attention'; why = 'No label or control name to find the control by.'; } else out.push({ a: 'Click', el: el(a, a.label || a.ctl, c === 'Click' || c === 'Clicked' ? 'button' : 'tab') }); break; }
        if (c === 'ExecuteShortcuts') { const k = a.args[0] || ''; if (/viewedit/i.test(k)) { out.push({ a: 'Click', el: { name: 'Edit', type: 'button', ctl: 'SystemDefinedViewEditButton', expr: exprFor('SystemDefinedViewEditButton', 'button'), screen: a.form, section: a.group } }); level = 'check'; why = 'The Edit shortcut becomes a click on Edit. Check it in a first run.'; }
          else if (/save/i.test(k)) out.push({ a: 'Click', el: { name: 'Save', type: 'button', ctl: 'SystemDefinedSaveButton', expr: exprFor('SystemDefinedSaveButton', 'button'), screen: a.form, section: a.group } });
          else { out.push({ a: 'Review', val: `Keyboard shortcut “${k}”` }); level = 'attention'; why = `Shortcut “${k}” has no mapping yet.`; } break; }
        if (c === 'RequestClose' || c === 'CloseForm') { out.push({ a: 'Click', el: { name: 'Close', type: 'button', ctl: 'SystemDefinedCloseButton', expr: exprFor('SystemDefinedCloseButton', 'button'), screen: a.form, section: a.group } }); level = 'check'; why = 'Closing the page becomes a click on Close. Check it in a first run.'; break; }
        if (c === 'SelectionPathChanged') { const pv = (a.args[0] || '').split('\\').pop().replace(/\s*\([^)]*\)\s*$/, ''); out.push({ a: 'Click', el: { name: pv || 'Tree item', type: 'button', ctl: '', expr: '', screen: a.form, section: a.group } }); level = 'check'; why = `Tree path “${a.args[0]}”: Avo clicks “${pv}”.`; break; }
        out.push({ a: 'Review', val: a.desc || `${c} on ${a.label || a.ctl}` }); level = 'attention'; why = `No rule yet for “${c}”${a.ctlType ? ` on a ${a.ctlType}` : ''}. Record this step in Avo Assure, or tell the migration team so a rule can be added.`; break; }
      default: if (kind === 'other') { out.push({ a: 'Review', val: a.desc || a.type }); level = 'attention'; why = `“${a.type}” isn’t converted yet.`; }
    }
    patterns.push({ key: pk, level: cause === 'rule' ? level : 'ok', cause, stepLevel: level });
    if (out.length) G.steps.push({ n: a.seq, action: a.desc, expected: '', ir: out, level, why, cause });
    if (level !== 'ok') issue(level, why, a, cause);
  }
  /* message validation → a final check of the message bar */
  if ((P.messages || []).length) { const G = group('Messages');
    for (const m of P.messages) { const r = value(m.text, ctx); [...String(r.val).matchAll(/\{\{([^}]+)\}\}/g)].forEach(x => uses.add(x[1]));
      const lv = r.attention ? 'attention' : 'check'; const why = r.attention || `RSAT checks the Infolog message (${m.operator}); Avo checks that the message bar shows this text. Check it in a first run.`;
      G.steps.push({ n: null, action: `Message ${m.operator === 'Contains' ? 'contains' : 'is'}: ${m.text}`, expected: m.text, ir: [{ a: 'Verify', el: { name: 'Message bar', type: 'label', ctl: '', expr: 'page.locator(".messageBar-message, [role=\\"alert\\"]").first()', screen: 'Application', section: 'Messages' }, val: r.val }], level: lv, why });
      issue(lv, why); } }
  const gen = P.general || {};
  if (gen.testUser && ctx.mainUser && gen.testUser.toLowerCase() !== ctx.mainUser.toLowerCase()) issue('check', `RSAT runs this test as ${gen.testUser}, not ${ctx.mainUser} like most tests. Give it an Avo Assure environment for that user, or one with the same security roles.`);
  const status = issues.reduce((s, x) => worst(s, x.level), 'ok');
  return { key: tc.key, adoId: tc.adoId, title: tc.title || rec.name, recording: rec.name, company: gen.company || '', testUser: gen.testUser || '', playbackOrder: parseInt(gen.playbackOrder, 10) || null,
    derivedFrom: tc.derivedFrom || null, status, issues, groups, data, uses: [...uses], makes: [...makes], patterns, steps: rec.actions.length };
}
module.exports = { convertCase, value, align, elType, exprFor };
