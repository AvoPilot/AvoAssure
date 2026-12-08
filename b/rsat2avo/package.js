'use strict';
/* Converts a corpus into one Avo Assure migration package, and checks chaining across each suite. */
const { convertCase } = require('./convert');
const pkg = { version: typeof RSAT2AVO_VERSION !== 'undefined' ? RSAT2AVO_VERSION : require('../package.json').version };

function buildPackage(corpus, opts = {}) {
  /* the test user most cases run as is the corpus default; only the exceptions are flagged */
  const users = {}; corpus.cases.forEach(c => { const u = c.params && c.params.general && c.params.general.testUser; if (u) users[u.toLowerCase()] = (users[u.toLowerCase()] || 0) + 1; });
  const mainUser = Object.entries(users).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || '';
  const comps = {}; corpus.cases.forEach(c => { const v = c.params && c.params.general && c.params.general.company; if (v) comps[v] = (comps[v] || 0) + 1; });
  const mainCompany = Object.entries(comps).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || '';
  /* RSAT variable names → readable Avo output names, unique across the package */
  const outputs = {}; const taken = new Set();
  const outName = (rsat, label) => { if (outputs[rsat]) return outputs[rsat]; if (!label) return rsat;
    let n = label; let i = 2; while (taken.has(n.toLowerCase())) n = `${label} (${i++})`; taken.add(n.toLowerCase()); outputs[rsat] = n; return n; };
  const ctx = { outName, mainUser };
  /* producers first, so names are settled before they are used */
  const order = [...corpus.cases].sort((a, b) => (a.derivedFrom ? 1 : 0) - (b.derivedFrom ? 1 : 0));
  const conv = new Map(); for (const tc of order) conv.set(tc.key, convertCase(tc, ctx));
  const cases = corpus.cases.map(tc => conv.get(tc.key));
  /* chaining: a value used must be produced by an earlier test case in the same suite (or earlier in the same case) */
  const suites = corpus.suites.map(s => ({ name: s.name, cases: s.cases.filter(k => conv.has(k)) }));
  for (const s of suites) { const made = new Set();
    s.cases.forEach(k => { const c = conv.get(k);
      for (const u of c.uses) if (!made.has(u) && !c.makes.includes(u)) { const known = cases.some(x => x.makes.includes(u));
        const msg = known ? `Uses {{${u}}}, which ${cases.filter(x => x.makes.includes(u)).map(x => x.adoId).join(', ')} saves, but that test case doesn’t run before it in suite “${s.name}”.` : `Uses {{${u}}}, which no test case in this migration saves. Add the test case that copies it, or give the value as data.`;
        if (!c.issues.some(i => i.msg === msg)) { c.issues.push({ level: 'attention', msg, step: null }); c.status = 'attention'; } }
      c.makes.forEach(m => made.add(m)); }); }
  const count = st => cases.filter(c => c.status === st).length;
  const steps = cases.filter(c => !c.derivedFrom).flatMap(c => c.groups.flatMap(g => g.steps));
  return { format: 'avo-migration', version: 1, generator: `rsat2avo ${pkg.version}`, createdAt: new Date().toISOString(), source: { tool: 'RSAT', input: opts.input || corpus.root, manifest: corpus.manifest ? { org: corpus.manifest.org, project: corpus.manifest.project, plan: corpus.manifest.plan } : null },
    defaults: { testUser: mainUser, company: mainCompany }, outputs, suites, cases,
    summary: { cases: cases.length, derived: cases.filter(c => c.derivedFrom).length, ready: count('ok'), check: count('check'), attention: count('attention'),
      steps: steps.length, stepsReady: steps.filter(s => s.level === 'ok').length, stepsCheck: steps.filter(s => s.level === 'check').length, stepsAttention: steps.filter(s => s.level === 'attention').length },
    problems: corpus.problems };
}
module.exports = { buildPackage };
