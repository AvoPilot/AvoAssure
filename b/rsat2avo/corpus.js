'use strict';
/* Finds RSAT test cases among a set of files: an RSAT working directory (<id>/attachments/…), a folder downloaded
   from Azure DevOps (with manifest.json), or any set of recordings and parameter files.
   buildCorpus() works on files in memory (browser or Node); loadCorpus() reads a folder from disk (Node only). */
const { readRecording } = require('./recording'); const { readParams } = require('./params');

const P = {
  norm: p => String(p).replace(/\\/g, '/').replace(/^\.\//, ''),
  dir: p => { const s = P.norm(p); const i = s.lastIndexOf('/'); return i < 0 ? '.' : s.slice(0, i); },
  base: (p, ext) => { let b = P.norm(p).split('/').pop(); if (ext && b.toLowerCase().endsWith(ext.toLowerCase())) b = b.slice(0, -ext.length); return b; },
  ext: p => { const b = P.base(p); const i = b.lastIndexOf('.'); return i < 0 ? '' : b.slice(i); }
};
const idFrom = s => { const m = /(?:^|[_\s\\/-])(\d{2,9})(?:[_\s.\\/-]|$)/.exec(s); return m ? m[1] : null; };
const toText = d => typeof d === 'string' ? d : new TextDecoder('utf-8').decode(d);

/* files: [{ path, data }] where data is a string, ArrayBuffer, Uint8Array or Buffer */
async function buildCorpus(files, opts = {}) {
  const recs = [], params = [], problems = [];
  let manifest = opts.manifest || null; let suitesFile = null, suitesCsv = null;
  for (const f of files) {
    const rel = P.norm(f.path); const name = P.base(rel).toLowerCase();
    try {
      if (name === 'manifest.json' && !manifest) { manifest = JSON.parse(toText(f.data)); continue; }
      if (name === 'suites.json') { suitesFile = JSON.parse(toText(f.data)); continue; }
      if (name === 'suites.csv') { suitesCsv = toText(f.data); continue; }
      if (/\.(xml|axtr)$/i.test(rel)) { const t = toText(f.data); if (!/<Recording[\s>]/.test(t.slice(0, 4000))) continue; recs.push({ file: rel, dir: P.dir(rel), rec: readRecording(t, P.base(rel)), id: idFrom(rel) }); }
      else if (/\.xlsx$/i.test(rel) && !/_(BAK|PARTIAL)\.xlsx$/i.test(rel) && !P.base(rel).startsWith('~$')) { const p = await readParams(f.data, rel); params.push({ file: rel, dir: P.dir(rel), p, id: (p.general && p.general.testCaseId && String(p.general.testCaseId).replace(/\D.*$/, '')) || idFrom(rel) }); }
    } catch (e) { problems.push({ file: rel, error: e.message }); }
  }
  const mcase = id => (manifest && manifest.cases && manifest.cases[id]) || {};
  const cases = new Map();
  const add = c => { if (!cases.has(c.key)) cases.set(c.key, c); return cases.get(c.key); };
  /* every parameter file is a test case (derived test cases have only a parameter file) */
  for (const p of params) {
    const id = p.id || p.file; const sameDir = recs.find(r => r.dir === p.dir) || recs.find(r => r.id && r.id === p.id);
    const c = add({ key: `ado:${id}`, adoId: p.id, title: mcase(id).title || '', paramsFile: p.file, params: p.p, recordingFile: sameDir ? sameDir.file : null, recording: sameDir ? sameDir.rec : null, derivedFrom: null, tags: mcase(id).tags || '' });
    if (!c.recording) {
      const parentId = mcase(id).parent; const byParent = parentId && recs.find(r => r.id === String(parentId));
      const want = (p.p.general && p.p.general.recordingName || '').trim().toLowerCase();
      const byName = want && recs.find(r => r.rec.name.trim().toLowerCase() === want || P.base(r.file, P.ext(r.file)).toLowerCase() === want);
      const hit = byParent || byName;
      if (hit) { c.recording = hit.rec; c.recordingFile = hit.file; c.derivedFrom = hit.id ? `ado:${hit.id}` : null; }
    }
  }
  /* recordings without a parameter file still count */
  for (const r of recs) { const id = r.id || r.file; if (![...cases.values()].some(c => c.recordingFile === r.file && !c.derivedFrom)) add({ key: `ado:${id}`, adoId: r.id, title: mcase(id).title || '', recordingFile: r.file, recording: r.rec, params: null, derivedFrom: null, tags: mcase(id).tags || '' }); }
  /* derived test cases: the ADO tag or parent link wins when the manifest has them */
  for (const c of cases.values()) { const m = mcase(c.adoId); if (m.parent && /RSAT:DerivedTestSteps/i.test(m.tags || '')) c.derivedFrom = `ado:${m.parent}`;
    if (!c.title) { let t = c.recording ? c.recording.name : (c.paramsFile || c.key);
      if (c.derivedFrom && c.recording) { let sfx = P.base(c.paramsFile || '', '.xlsx').replace(/_\d+_Base$/i, '').replace(/_/g, ' ').trim(); const rn = c.recording.name.toLowerCase();
        if (sfx.toLowerCase().startsWith(rn)) sfx = sfx.slice(rn.length).trim(); t += sfx ? ` – ${sfx}` : ` – data set ${c.adoId}`; }
      c.title = t; } }
  /* suites: from Azure DevOps (manifest), suites.json/csv, or one suite in playback order */
  let suites = manifest && manifest.suites ? manifest.suites.map(s => ({ name: s.name, cases: s.cases.map(x => `ado:${x.id || x}`) })) : null;
  if (!suites && suitesFile) suites = suitesFile.suites.map(s => ({ name: s.name, cases: s.cases.map(x => `ado:${x}`) }));
  if (!suites && suitesCsv) { const m = new Map(); suitesCsv.split(/\r?\n/).slice(1).forEach(l => { const [s, id] = l.split(',').map(x => (x || '').trim()); if (s && id) { if (!m.has(s)) m.set(s, []); m.get(s).push(`ado:${id}`); } }); suites = [...m].map(([name, cs]) => ({ name, cases: cs })); }
  if (!suites) { const all = [...cases.values()].sort((a, b) => ((a.params && +a.params.general.playbackOrder) || 0) - ((b.params && +b.params.general.playbackOrder) || 0) || String(a.adoId).localeCompare(String(b.adoId), undefined, { numeric: true })); suites = [{ name: opts.suiteName || 'RSAT test cases', cases: all.map(c => c.key) }]; }
  return { root: opts.root || '', manifest, cases: [...cases.values()], suites, problems, files: { recordings: recs.length, params: params.length } };
}
/* Node: read a folder */
async function loadCorpus(root, opts = {}) {
  const fs = require('fs'); const path = require('path'); root = path.resolve(root);
  const walk = (dir, out = []) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.name.startsWith('.') || e.name === 'node_modules') continue; const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else if (/\.(xml|axtr|xlsx|json|csv)$/i.test(e.name)) out.push(p); } return out; };
  const files = walk(root).map(f => ({ path: path.relative(root, f), data: fs.readFileSync(f) }));
  return buildCorpus(files, { ...opts, root });
}
module.exports = { buildCorpus, loadCorpus, idFrom };
