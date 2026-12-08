'use strict';
/* Task Recorder developer recording (Recording.xml / .axtr) → ordered user actions with their step group and form.
   Structure: <Recording><Name/><RootScope><Children><Node i:type="Scope|MenuItemUserAction|CommandUserAction|
   PropertyUserAction|TaskUserAction|InfoUserAction|ValidationUserAction|…">…</Node></Children></RootScope></Recording> */
const X = require('./xml');

const PLUMBING_FORMS = /^(SysBPMPane|SysTaskRecorderPane|SysHelpPane)$/i;

function readRecording(xmlText, fileName) {
  const doc = X.parse(xmlText);
  const rec = X.find(doc, 'Recording');
  if (!rec) throw new Error(`${fileName || 'File'} isn’t a Task Recorder recording (no <Recording> element).`);
  const name = X.text(rec, 'Name') || X.text(rec, 'Description') || fileName || 'Recording';
  const root = X.kid(rec, 'RootScope') || X.find(rec, 'RootScope');
  const actions = [];
  let groupStack = [], formStack = [], subtask = null;
  const props = node => { const o = {}; for (const c of node.children || []) if (!c.children.length || c.name === 'Description') o[c.name] = X.text(c); return o; };
  const args = node => X.kids(X.kid(node, 'Arguments'), 'CommandArgument').map(a => X.text(a, 'Value'));
  function walk(scope) {
    for (const node of X.kids(X.kid(scope, 'Children'), 'Node')) {
      const type = X.attr(node, 'type') || 'Node';
      if (type === 'Scope') {
        const isGroup = X.text(node, 'IsStepGroup') === 'true';
        const isForm = X.text(node, 'IsForm') === 'true';
        const priv = X.text(node, 'ScopeType') === 'Private';
        const nm = X.text(node, 'Name');
        if (isGroup) groupStack.push(X.text(node, 'Description') || nm || 'Steps');
        const pushForm = isForm && !PLUMBING_FORMS.test(nm);
        if (pushForm) formStack.push({ name: nm, lookup: priv || /_Lookup$|Lookup$/i.test(nm) });
        walk(node);
        if (pushForm) formStack.pop();
        if (isGroup) groupStack.pop();
        continue;
      }
      const p = props(node);
      if (p.SystemGenerated === 'true') continue;
      const a = {
        seq: actions.length + 1, type, desc: p.Description || '', command: p.CommandName || '', ctl: p.ControlName || '', label: p.ControlLabel || '',
        ctlType: p.ControlType || '', value: p.Value !== undefined ? p.Value : '', uat: p.UserActionType || '', prop: p.PropertyName || '',
        list: p.ListContext || '', row: p.RowIndex !== undefined && p.RowIndex !== '' ? parseInt(p.RowIndex, 10) : null,
        dataSource: p.BoundDataSource || '', field: p.BoundProperty || '', menuItem: p.MenuItemName || '', menuType: p.MenuItemType || '',
        navPath: X.kids(X.kid(node, 'NavigationPath'), 'string').map(s => X.text(s)), args: args(node),
        note: p.Notes || p.Text || '', taskName: p.Name || '', variable: p.VariableName || p.Variable || '',
        group: groupStack[groupStack.length - 1] || '', subtask, form: (formStack[formStack.length - 1] || {}).name || '', inLookup: !!(formStack[formStack.length - 1] || {}).lookup,
        raw: p
      };
      if (type === 'TaskUserAction') { if (/begin/i.test(a.uat)) subtask = a.taskName || a.desc; else if (/end/i.test(a.uat)) subtask = null; }
      actions.push(a);
    }
  }
  if (root) walk(root);
  return { name, actions };
}

/* what an action is, in one word, independent of how it is later mapped */
function classify(a) {
  if (a.type === 'MenuItemUserAction') return 'navigate';
  if (a.type === 'InfoUserAction') return 'note';
  if (a.type === 'TaskUserAction') return 'subtask';
  if (a.type === 'ValidationUserAction' || /validat/i.test(a.uat) || /^Validate (that|the)/i.test(a.desc)) return 'validate';
  if (/copy|clipboard/i.test(a.uat) || /copy|clipboard/i.test(a.type) || /^Note the value in the /i.test(a.desc)) return 'copy';
  if (a.type === 'PropertyUserAction') return 'input';
  if (a.type === 'CommandUserAction') return 'command';
  return 'other';
}
module.exports = { readRecording, classify };
