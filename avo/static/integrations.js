/* Avo Assure: real connections to test management tools (runs inside the live recorder, so tokens never touch the browser's storage) */
'use strict';
const ent = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const strip = html => ent(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<li[^>]*>/gi, '- ').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const xmlEsc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const trimUrl = u => String(u || '').trim().replace(/\/+$/, '');
const b64 = s => Buffer.from(s).toString('base64');

async function call(url, opts, what) {
  let r;
  try { r = await fetch(url, opts); } catch (e) { throw new Error(`Couldn’t reach ${what || url}: ${e.cause && e.cause.code ? e.cause.code : e.message}. Check the URL, your network or proxy.`); }
  const text = await r.text(); let body = null; try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
  if (!r.ok) {
    const msg = (body && (body.message || (body.errorMessages && body.errorMessages.join(' ')) || (body.errors && JSON.stringify(body.errors)))) || (typeof body === 'string' ? body.slice(0, 200) : '');
    if (r.status === 401 || r.status === 403) throw new Error(`Access denied by ${what || 'the server'} (${r.status}). Check the username and token, and that the token has read${opts && opts.method === 'POST' ? ' and write' : ''} access.`);
    if (r.status === 404) throw new Error(`Not found (404) at ${what || url}. Check the URL and project.`);
    throw new Error(`${what || 'Server'} returned ${r.status}${msg ? ': ' + msg : ''}`);
  }
  return body;
}
/* user stories: “As a…, I want…, so that…” plus acceptance criteria */
function storyFrom(title, text, acText) {
  const t = (text || '').replace(/\s+/g, ' ');
  const m = t.match(/As an? (.+?),? I (?:want|need|would like) (?:to )?(.+?)(?:,? so that (.+?))?(?:\.|$)/i);
  const acSrc = acText || ((text || '').split(/acceptance criteria:?/i)[1] || '');
  let ac = acSrc.split(/\n+/).map(x => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(x => x.length > 6);
  if (!ac.length) ac = (text || '').split(/\n+/).map(x => x.trim()).filter(x => /^(given|when|then|and)\b/i.test(x) || /\b(must|shall|should|cannot|only)\b/i.test(x));
  return { title, role: m ? m[1].trim() : 'user', want: m ? m[2].trim() : title.toLowerCase(), ac: ac.slice(0, 20) };
}
const adf = node => { if (!node) return ''; if (typeof node === 'string') return node; if (node.type === 'text') return node.text || ''; const kids = (node.content || []).map(adf).join(''); return ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote'].includes(node.type) ? kids + '\n' : node.type === 'hardBreak' ? '\n' : kids; };
const adfDoc = (summaryLines) => ({ type: 'doc', version: 1, content: [{ type: 'orderedList', content: summaryLines.map(l => ({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: l }] }] })) }] });

/* ---------- Azure DevOps ---------- */
const ado = {
  h: c => ({ Authorization: 'Basic ' + b64((c.user || '') + ':' + c.token), 'Content-Type': 'application/json' }),
  base: c => trimUrl(c.url), p: c => encodeURIComponent(c.project),
  async test(c) { const r = await call(`${ado.base(c)}/_apis/projects/${ado.p(c)}?api-version=7.0`, { headers: ado.h(c) }, 'Azure DevOps'); return { name: r.name || c.project }; },
  async batch(c, ids) { const out = []; for (let i = 0; i < ids.length; i += 200) { const r = await call(`${ado.base(c)}/_apis/wit/workitemsbatch?api-version=7.0`, { method: 'POST', headers: ado.h(c), body: JSON.stringify({ ids: ids.slice(i, i + 200), fields: ['System.Id', 'System.Title', 'System.WorkItemType', 'System.State', 'System.Description', 'Microsoft.VSTS.Common.AcceptanceCriteria', 'Microsoft.VSTS.TCM.Steps'] }) }, 'Azure DevOps'); out.push(...(r.value || [])); } return out; },
  steps(xml) { const out = []; String(xml || '').replace(/<step\b[^>]*>([\s\S]*?)<\/step>/gi, (m, inner) => { const ps = []; inner.replace(/<parameterizedString[^>]*>([\s\S]*?)<\/parameterizedString>/gi, (x, v) => { ps.push(strip(ent(v))); return x; }); if (ps[0]) out.push({ n: String(out.length + 1), action: ps[0], expected: ps[1] || '' }); return m; }); return out; },
  toItem(wi) { const f = wi.fields || {}; const kind = f['System.WorkItemType']; const id = String(wi.id); const title = f['System.Title'] || ''; const it = { id, kind, title, state: f['System.State'] };
    if (/test case/i.test(kind)) it.cases = [{ title: `${id}: ${title}`, steps: ado.steps(f['Microsoft.VSTS.TCM.Steps']) }];
    else if (/story|requirement|feature|product backlog item|bug/i.test(kind)) it.story = storyFrom(title, strip(f['System.Description']), strip(f['Microsoft.VSTS.Common.AcceptanceCriteria']));
    else it.text = `${title}\n${strip(f['System.Description'])}`; return it; },
  async list(c) {
    const q = `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.WorkItemType] IN ('Epic','Feature','User Story','Product Backlog Item','Requirement','Test Case','Bug') ORDER BY [System.ChangedDate] DESC`;
    const r = await call(`${ado.base(c)}/${ado.p(c)}/_apis/wit/wiql?api-version=7.0&$top=300`, { method: 'POST', headers: ado.h(c), body: JSON.stringify({ query: q }) }, 'Azure DevOps');
    const ids = (r.workItems || []).map(x => x.id).slice(0, 300); const items = ids.length ? (await ado.batch(c, ids)).map(ado.toItem) : [];
    let plans = []; try { const pr = await call(`${ado.base(c)}/${ado.p(c)}/_apis/testplan/plans?api-version=7.0`, { headers: ado.h(c) }, 'Azure DevOps'); plans = (pr.value || []).map(p => ({ id: 'plan-' + p.id, planId: p.id, kind: 'Test plan', title: p.name })); } catch (e) { }
    return plans.concat(items.filter(i => !i.cases || i.cases[0].steps.length));
  },
  async expand(c, item) { if (!item.planId) return item; const sr = await call(`${ado.base(c)}/${ado.p(c)}/_apis/testplan/Plans/${item.planId}/suites?api-version=7.0`, { headers: ado.h(c) }, 'Azure DevOps'); const ids = new Set();
    for (const s of sr.value || []) { const tc = await call(`${ado.base(c)}/${ado.p(c)}/_apis/testplan/Plans/${item.planId}/Suites/${s.id}/TestCase?api-version=7.0`, { headers: ado.h(c) }, 'Azure DevOps'); (tc.value || []).forEach(x => x.workItem && ids.add(x.workItem.id)); }
    const wis = ids.size ? await ado.batch(c, [...ids]) : []; return { ...item, cases: wis.map(ado.toItem).filter(i => i.cases).map(i => i.cases[0]).filter(cs => cs.steps.length) }; },
  async publish(c, tests, opt) { const out = [];
    for (const t of tests) { const xml = `<steps id="0" last="${t.steps.length + 1}">` + t.steps.map((s, i) => `<step id="${i + 2}" type="ValidateStep"><parameterizedString isformatted="true">${xmlEsc(`<DIV><P>${xmlEsc(s[0])}</P></DIV>`)}</parameterizedString><parameterizedString isformatted="true">${xmlEsc(`<DIV><P>${xmlEsc(s[1] || '')}</P></DIV>`)}</parameterizedString><description/></step>`).join('') + '</steps>';
      const ops = [{ op: 'add', path: '/fields/System.Title', value: t.title }, { op: 'add', path: '/fields/Microsoft.VSTS.TCM.Steps', value: xml }, { op: 'add', path: '/fields/System.Tags', value: ['pAIlot', ...(t.tags || [])].join('; ') }];
      if (opt.area) ops.push({ op: 'add', path: '/fields/System.AreaPath', value: opt.area }); if (t.priority) ops.push({ op: 'add', path: '/fields/Microsoft.VSTS.Common.Priority', value: t.priority });
      const r = await call(`${ado.base(c)}/${ado.p(c)}/_apis/wit/workitems/$Test%20Case?api-version=7.0`, { method: 'POST', headers: { ...ado.h(c), 'Content-Type': 'application/json-patch+json' }, body: JSON.stringify(ops) }, 'Azure DevOps');
      out.push({ id: t.id, key: '#' + r.id, url: `${ado.base(c)}/${ado.p(c)}/_workitems/edit/${r.id}` }); }
    return out; }
};
/* ---------- Jira (Cloud: email + API token; Server/Data Center: personal access token) ---------- */
const jira = {
  h: c => ({ Authorization: c.user ? 'Basic ' + b64(c.user + ':' + c.token) : 'Bearer ' + c.token, 'Content-Type': 'application/json', Accept: 'application/json' }),
  base: c => trimUrl(c.url),
  async test(c) { const r = await call(`${jira.base(c)}/rest/api/${c.user ? 3 : 2}/project/${encodeURIComponent(c.project)}`, { headers: jira.h(c) }, 'Jira'); return { name: r.name || c.project }; },
  async search(c, jql, fields) { const q = `jql=${encodeURIComponent(jql)}&maxResults=100&fields=${fields}`;
    if (c.user) { try { const r = await call(`${jira.base(c)}/rest/api/3/search/jql?${q}`, { headers: jira.h(c) }, 'Jira'); return r.issues || []; } catch (e) { if (!/404|410/.test(e.message)) throw e; } }
    const r = await call(`${jira.base(c)}/rest/api/2/search?${q}`, { headers: jira.h(c) }, 'Jira'); return r.issues || []; },
  async list(c) { const iss = await jira.search(c, `project = "${c.project}" ORDER BY updated DESC`, 'summary,issuetype,description,status');
    return iss.map(i => { const f = i.fields || {}; const kind = (f.issuetype && f.issuetype.name) || 'Issue'; const desc = typeof f.description === 'string' ? f.description : adf(f.description); const it = { id: i.key, kind, title: f.summary || '', state: f.status && f.status.name };
      if (/story|requirement|bug|task/i.test(kind)) it.story = storyFrom(it.title, desc); else if (/test/i.test(kind)) { const steps = desc.split(/\n+/).map(x => x.trim()).filter(x => /^\d+[.)]/.test(x)).map((x, k) => { const p = x.replace(/^\d+[.)]\s*/, '').split(/\s*(?:->|→|=>|\|\s*expected:?)\s*/i); return { n: String(k + 1), action: p[0], expected: p[1] || '' }; }); if (steps.length) it.cases = [{ title: `${i.key}: ${it.title}`, steps }]; else it.text = `${it.title}\n${desc}`; } else it.text = `${it.title}\n${desc}`; return it; }); },
  async expand(c, item) { return item; },
  async publish(c, tests, opt) { const out = [];
    for (const t of tests) { const lines = t.steps.map(s => `${s[0]}${s[1] ? ' → ' + s[1] : ''}`);
      const body = { fields: { project: { key: c.project }, summary: t.title.slice(0, 250), issuetype: { name: opt.issueType || 'Task' }, labels: ['pAIlot'], description: c.user ? adfDoc(lines) : lines.map((l, i) => `${i + 1}. ${l}`).join('\n') } };
      const r = await call(`${jira.base(c)}/rest/api/${c.user ? 3 : 2}/issue`, { method: 'POST', headers: jira.h(c), body: JSON.stringify(body) }, 'Jira');
      out.push({ id: t.id, key: r.key, url: `${jira.base(c)}/browse/${r.key}` }); }
    return out; }
};
/* ---------- Zephyr Scale (Cloud API v2, API access token) ---------- */
const ZS = 'https://api.zephyrscale.smartbear.com/v2';
const zephyr = {
  h: c => ({ Authorization: 'Bearer ' + c.token, 'Content-Type': 'application/json' }),
  async test(c) { await call(`${ZS}/testcases?projectKey=${encodeURIComponent(c.project)}&maxResults=1`, { headers: zephyr.h(c) }, 'Zephyr Scale'); return { name: c.project }; },
  async list(c) { const r = await call(`${ZS}/testcases?projectKey=${encodeURIComponent(c.project)}&maxResults=100`, { headers: zephyr.h(c) }, 'Zephyr Scale'); const out = [];
    for (const tc of r.values || []) { let steps = []; try { const s = await call(`${ZS}/testcases/${tc.key}/teststeps?maxResults=100`, { headers: zephyr.h(c) }, 'Zephyr Scale'); steps = (s.values || []).filter(v => v.inline).map((v, k) => ({ n: String(k + 1), action: strip(v.inline.description), expected: strip(v.inline.expectedResult) })); } catch (e) { }
      out.push({ id: tc.key, kind: 'Test case', title: tc.name, cases: steps.length ? [{ title: `${tc.key}: ${tc.name}`, steps }] : undefined, text: steps.length ? undefined : `${tc.name}\n${strip(tc.objective)}` }); }
    return out; },
  async expand(c, item) { return item; },
  async publish(c, tests) { const out = [];
    for (const t of tests) { const r = await call(`${ZS}/testcases`, { method: 'POST', headers: zephyr.h(c), body: JSON.stringify({ projectKey: c.project, name: t.title.slice(0, 250), objective: t.objective || '', labels: ['pAIlot'] }) }, 'Zephyr Scale');
      await call(`${ZS}/testcases/${r.key}/teststeps`, { method: 'POST', headers: zephyr.h(c), body: JSON.stringify({ mode: 'OVERWRITE', items: t.steps.map(s => ({ inline: { description: s[0], expectedResult: s[1] || '' } })) }) }, 'Zephyr Scale');
      out.push({ id: t.id, key: r.key, url: r.self || '' }); }
    return out; }
};
/* ---------- Xray (Cloud: client ID and secret) ---------- */
const XR = 'https://xray.cloud.getxray.app/api/v2';
const xray = {
  async tok(c) { if (c._t && c._te > Date.now()) return c._t; const t = await call(`${XR}/authenticate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: c.user, client_secret: c.token }) }, 'Xray'); c._t = t; c._te = Date.now() + 20 * 60000; return t; },
  async gql(c, query, variables) { const r = await call(`${XR}/graphql`, { method: 'POST', headers: { Authorization: 'Bearer ' + await xray.tok(c), 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) }, 'Xray'); if (r.errors && r.errors.length) throw new Error('Xray: ' + r.errors.map(e => e.message).join('; ')); return r.data; },
  async test(c) { await xray.tok(c); return { name: c.project }; },
  async list(c) { const d = await xray.gql(c, `query($jql:String){ getTests(jql:$jql, limit:100){ results{ issueId jira(fields:["key","summary"]) steps{ action data result } } } }`, { jql: `project = "${c.project}"` });
    return ((d.getTests && d.getTests.results) || []).map(t => { const j = t.jira || {}; const steps = (t.steps || []).map((s, k) => ({ n: String(k + 1), action: strip(s.action) + (s.data ? ` (e.g., ${strip(s.data)})` : ''), expected: strip(s.result) })); return { id: j.key || t.issueId, kind: 'Test', title: j.summary || '', cases: steps.length ? [{ title: `${j.key}: ${j.summary}`, steps }] : undefined, text: steps.length ? undefined : j.summary }; }); },
  async expand(c, item) { return item; },
  async publish(c, tests) { const out = [];
    for (const t of tests) { const d = await xray.gql(c, `mutation($steps:[CreateStepInput], $jira:JSON!){ createTest(testType:{name:"Manual"}, steps:$steps, jira:$jira){ test{ issueId jira(fields:["key"]) } warnings } }`, { steps: t.steps.map(s => ({ action: s[0], data: '', result: s[1] || '' })), jira: { fields: { summary: t.title.slice(0, 250), project: { key: c.project } } } });
      const k = d.createTest.test.jira.key; out.push({ id: t.id, key: k, url: '' }); }
    return out; }
};
const TOOLS = { ado, jira, zephyr, xray };
async function handle(path, body) {
  const t = TOOLS[body.tool]; if (!t) return { ok: false, reason: 'This tool can’t be connected yet. Import an exported file under Upload instead.' };
  const c = body.conn || {}; if (!c.token) return { ok: false, reason: 'Enter the access token.' };
  try {
    if (path === '/int/test') return { ok: true, ...(await t.test(c)) };
    if (path === '/int/list') return { ok: true, items: await t.list(c) };
    if (path === '/int/expand') return { ok: true, item: await t.expand(c, body.item || {}) };
    if (path === '/int/publish') return { ok: true, created: await t.publish(c, body.tests || [], body.options || {}) };
  } catch (e) { return { ok: false, reason: e.message }; }
  return { ok: false, reason: 'Unknown request' };
}
/* ---------- Migrate: download RSAT tests and results from Azure DevOps (token in memory only) ---------- */
const mig = {
  base: c => trimUrl(c.url), p: c => encodeURIComponent(c.project), V: 'api-version=7.1',
  h: c => ({ Authorization: 'Basic ' + b64(':' + c.token), Accept: 'application/json' }),
  async get(c, u) { return call(u, { headers: mig.h(c) }, 'Azure DevOps'); },
  async all(c, u) { let out = [], token = null, n = 0;
    do { const url = token ? u + '&continuationToken=' + encodeURIComponent(token) : u; let r; try { r = await fetch(url, { headers: mig.h(c) }); } catch (e) { throw new Error(`Couldn’t reach Azure DevOps: ${e.cause && e.cause.code || e.message}. Check the URL, your network or proxy.`); }
      if (r.status === 401 || r.status === 403) throw new Error(`Azure DevOps refused access (${r.status}). The token needs Work Items (read) and Test Management (read).`);
      if (r.status === 404) throw new Error('Not found (404). Check the organization URL and project name.');
      if ((r.headers.get('content-type') || '').includes('text/html')) throw new Error('Azure DevOps returned a sign-in page: the token isn’t valid for this organization.');
      if (!r.ok) throw new Error(`Azure DevOps returned ${r.status}`);
      const j = await r.json(); out = out.concat(j.value || []); token = r.headers.get('x-ms-continuationtoken'); } while (token && ++n < 50);
    return out; },
  async plans(c) { const ps = await mig.all(c, `${mig.base(c)}/${mig.p(c)}/_apis/testplan/plans?${mig.V}`); return ps.map(p => ({ id: p.id, name: p.name, state: p.state || '' })); },
  async suites(c, plan) { const ss = await mig.all(c, `${mig.base(c)}/${mig.p(c)}/_apis/testplan/Plans/${plan}/suites?${mig.V}`); return ss.map(s => ({ id: s.id, name: s.name, parent: s.parentSuite ? s.parentSuite.id : null })); },
  async fetch(c, plan, only) {
    const P = await mig.get(c, `${mig.base(c)}/${mig.p(c)}/_apis/testplan/plans/${plan}?${mig.V}`);
    let suites = await mig.suites(c, plan); if (only && only.length) suites = suites.filter(s => only.map(String).includes(String(s.id)));
    const manifest = { source: 'azure-devops', org: mig.base(c), project: c.project, plan: { id: P.id, name: P.name }, fetchedAt: new Date().toISOString(), suites: [], cases: {} };
    const ids = new Set();
    for (const s of suites) { const tcs = await mig.all(c, `${mig.base(c)}/${mig.p(c)}/_apis/testplan/Plans/${plan}/Suites/${s.id}/TestCase?${mig.V}`); if (!tcs.length) continue;
      const cs = tcs.map((t, i) => ({ id: String(t.workItem.id), order: t.order !== undefined ? t.order : i })).sort((a, b) => a.order - b.order); cs.forEach(x => ids.add(x.id)); manifest.suites.push({ id: s.id, name: s.name, cases: cs.map(x => x.id) }); }
    const files = []; const list = [...ids];
    for (let i = 0; i < list.length; i += 200) {
      const j = await mig.get(c, `${mig.base(c)}/_apis/wit/workitems?ids=${list.slice(i, i + 200).join(',')}&$expand=relations&${mig.V}`);
      for (const wi of j.value || []) { const id = String(wi.id); const f = wi.fields || {}; const rel = wi.relations || []; const par = (rel.find(r => r.rel === 'System.LinkTypes.Hierarchy-Reverse') || {}).url;
        manifest.cases[id] = { title: f['System.Title'] || '', tags: f['System.Tags'] || '', parent: par ? par.split('/').pop() : null };
        for (const a of rel.filter(r => r.rel === 'AttachedFile')) { const name = (a.attributes && a.attributes.name) || ''; if (!/\.(xml|axtr|xlsx)$/i.test(name)) continue;
          let r; try { r = await fetch(a.url + (a.url.includes('?') ? '&' : '?') + 'download=true&' + mig.V, { headers: { Authorization: mig.h(c).Authorization } }); } catch (e) { throw new Error('Couldn’t download ' + name); }
          if (!r.ok) throw new Error(`Couldn’t download ${name} (${r.status})`);
          files.push({ path: `${id}/attachments/${name.replace(/[\\/:*?"<>|]/g, '_')}`, b64: Buffer.from(await r.arrayBuffer()).toString('base64') }); } } }
    return { manifest, files };
  },
  async results(c, plan) {
    const runs = (await mig.all(c, `${mig.base(c)}/${mig.p(c)}/_apis/test/runs?planId=${plan}&includeRunDetails=true&${mig.V}`)).filter(r => r.state === 'Completed').sort((a, b) => new Date(b.completedDate) - new Date(a.completedDate)).slice(0, 10);
    const best = {}; for (const r of runs) for (const x of await mig.all(c, `${mig.base(c)}/${mig.p(c)}/_apis/test/Runs/${r.id}/results?${mig.V}`)) { const id = String((x.testCase || {}).id || ''); if (!id || best[id]) continue; best[id] = { id, outcome: x.outcome, durationMs: x.durationInMs || 0, error: x.errorMessage || '', run: r.id }; }
    return best;
  }
};
async function handleMig(path, body) {
  const c = body.conn || {}; if (!c.url || !/^https?:\/\//i.test(c.url)) return { ok: false, reason: 'Enter the organization URL, starting with https://' };
  if (!c.project) return { ok: false, reason: 'Enter the project.' }; if (!c.token) return { ok: false, reason: 'Enter the access token.' };
  try {
    if (path === '/mig/ado/plans') return { ok: true, plans: await mig.plans(c) };
    if (path === '/mig/ado/suites') return { ok: true, suites: await mig.suites(c, body.plan) };
    if (path === '/mig/ado/fetch') return { ok: true, ...(await mig.fetch(c, body.plan, body.suites)) };
    if (path === '/mig/ado/results') return { ok: true, results: await mig.results(c, body.plan) };
  } catch (e) { return { ok: false, reason: e.message }; }
  return { ok: false, reason: 'Unknown request' };
}
module.exports = { handleMig, handle, _test: { ado, jira, storyFrom, strip, adf } };
