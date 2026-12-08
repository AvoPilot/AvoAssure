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
/* ---------- SAP Cloud ALM (service key: OAuth client credentials) ---------- */
/* APIs: Projects /calm-projects/v1, Test Cases /calm-testmanagement/v1 (ManualTestCases, Activities, Actions),
   Test Plans /calm-testmanagement-testplans/v1 (TestPlans, TestCaseAssignments; SAP marks this API beta). */
const isUuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const calm = {
  api: c => trimUrl(c.url).replace(/\/api$/i, '') + '/api',
  tokenUrl: c => { let u = trimUrl(c.auth); if (!u) throw new Error('Enter the token URL (uaa.url in the Cloud ALM service key).'); if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return /\/oauth\/token$/i.test(u) ? u : u + '/oauth/token'; },
  async tok(c) {
    if (c._t && c._te > Date.now()) return c._t;
    if (!c.user) throw new Error('Enter the client ID (clientid in the Cloud ALM service key).');
    let r; try { r = await call(calm.tokenUrl(c), { method: 'POST', headers: { Authorization: 'Basic ' + b64(c.user + ':' + c.token), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: 'grant_type=client_credentials' }, 'the Cloud ALM token service'); }
    catch (e) { if (/\((401|403)\)/.test(e.message)) throw new Error('Cloud ALM rejected the client ID or client secret. Copy clientid and clientsecret again from the service key, and check that the token URL is the service key’s uaa.url.'); throw e; }
    if (!r || !r.access_token) throw new Error('The Cloud ALM token service did not return an access token. Check the token URL, client ID and client secret.');
    c._t = r.access_token; c._te = Date.now() + Math.max(60, (r.expires_in || 3600) - 120) * 1000; return c._t;
  },
  async get(c, path, what) { const t = await calm.tok(c); try { return await call(calm.api(c) + path, { headers: { Authorization: 'Bearer ' + t, Accept: 'application/json' } }, what || 'SAP Cloud ALM'); }
    catch (e) { if (/\((401|403)\)/.test(e.message)) { const err = new Error(`${what || 'SAP Cloud ALM'} refused access (${/\(403\)/.test(e.message) ? 403 : 401}). The service key needs read access (scopes such as calm-api.testcases.read and calm-api.testplans.read).`); err.status = 403; throw err; } throw e; } },
  rows: r => Array.isArray(r) ? r : (r && (r.value || r.results || r.items || r.projects || (r.d && r.d.results))) || [],
  async all(c, path, what) { let out = [], next = path, n = 0;
    while (next && n++ < 50) { const r = await calm.get(c, next, what); out = out.concat(calm.rows(r)); const nl = r && r['@odata.nextLink']; next = nl ? (/^https?:/i.test(nl) ? nl.replace(calm.api(c), '') : (nl.startsWith('/') ? nl : path.split('?')[0].replace(/[^/]+$/, '') + nl)) : null; }
    return out; },
  /* filter by a parent id: Edm.Guid keys are unquoted in OData v4, string keys quoted; try both */
  async byParent(c, svc, set, field, id) { const q = v => `${svc}/${set}?$filter=${encodeURIComponent(`${field} eq ${v}`)}`;
    try { return await calm.all(c, q(id), 'SAP Cloud ALM ' + set); } catch (e) { if (!/ 400\b|returned 400/.test(e.message)) throw e; return calm.all(c, q(`'${id}'`), 'SAP Cloud ALM ' + set); } },
  id: o => o.uuid || o.ID || o.id || o.testPlanUuid || '',
  label: o => o.title || o.name || o.description || o.displayId || calm.id(o),
  async project(c) {
    const want = (c.project || '').trim().toLowerCase(); if (!want) return null;
    let ps; try { ps = calm.rows(await calm.get(c, '/calm-projects/v1/projects', 'SAP Cloud ALM Projects')); } catch (e) { return { name: c.project, id: null, note: 'projects not readable' }; }
    const p = ps.find(x => String(x.name || x.title || '').trim().toLowerCase() === want) || ps.find(x => String(x.id || x.uuid || '') === c.project.trim()) || ps.find(x => String(x.name || '').toLowerCase().includes(want));
    if (!p) throw new Error(`No Cloud ALM project called “${c.project}”. Projects this key can read: ${ps.slice(0, 8).map(x => x.name || x.title).filter(Boolean).join(', ') || 'none'}.`);
    return { name: p.name || p.title || c.project, id: p.id || p.uuid || null };
  },
  inProject: (o, pid) => !pid || !('projectId' in o || 'project_ID' in o || 'projectUuid' in o) || [o.projectId, o.project_ID, o.projectUuid].includes(pid),
  async test(c) { await calm.tok(c); const p = await calm.project(c); c._p = p; const host = ((trimUrl(c.url).match(/^https?:\/\/([^/.:]+)/i) || [])[1] || '').replace(/^\d+$/, ''); return { name: p ? p.name : (host || 'SAP Cloud ALM'), tenant: host }; },
  async list(c) {
    const p = c._p || await calm.project(c); const pid = p && p.id;
    try {
      const plans = (await calm.all(c, '/calm-testmanagement-testplans/v1/TestPlans?$top=1000', 'SAP Cloud ALM Test Plans')).filter(o => calm.inProject(o, pid));
      return plans.map(o => ({ id: o.displayId || calm.id(o), kind: 'Test plan', title: calm.label(o), state: o.statusCode || o.status || '', planId: 'plan:' + calm.id(o) }));
    } catch (e) {
      if (!/\b(404|403)\b/.test(e.message)) throw e;
      /* Test Plans API not enabled for this key: offer the project's manual test cases instead */
      const tcs = (await calm.all(c, '/calm-testmanagement/v1/ManualTestCases?$top=1000', 'SAP Cloud ALM Test Cases')).filter(o => calm.inProject(o, pid));
      return tcs.map(o => ({ id: o.displayId || calm.id(o), kind: 'Test case', title: calm.label(o), state: o.statusCode || '', planId: 'tc:' + calm.id(o) }));
    }
  },
  async testCase(c, uuid) {
    const tc = await calm.get(c, `/calm-testmanagement/v1/ManualTestCases/${encodeURIComponent(uuid)}`, 'SAP Cloud ALM Test Cases').catch(async e => { if (!/\b(400|404)\b/.test(e.message)) throw e; const r = await calm.byParent(c, '/calm-testmanagement/v1', 'ManualTestCases', 'uuid', uuid); if (!r[0]) throw e; return r[0]; });
    const seq = (a, b) => (a.sequence || 0) - (b.sequence || 0);
    const acts = (await calm.byParent(c, '/calm-testmanagement/v1', 'Activities', 'parent_ID', uuid)).sort(seq);
    const steps = [];
    for (const a of acts) {
      const actions = (await calm.byParent(c, '/calm-testmanagement/v1', 'Actions', 'parent_ID', calm.id(a))).sort(seq);
      for (const x of actions) { const d = strip(x.description); const t = strip(x.title); steps.push({ n: String(steps.length + 1), action: d && d.toLowerCase() !== t.toLowerCase() ? `${t}: ${d}` : t, expected: strip(x.expectedResult), group: strip(a.title) }); }
      if (!actions.length && a.title) steps.push({ n: String(steps.length + 1), action: strip(a.title) + (a.description ? ': ' + strip(a.description) : ''), expected: '', group: strip(a.title) });
    }
    return { title: `${tc.displayId ? tc.displayId + ': ' : ''}${calm.label(tc)}`, steps };
  },
  async expand(c, item) {
    const [k, uuid] = String(item.planId || '').split(/:(.+)/);
    let ids = [];
    if (k === 'tc') ids = [uuid];
    else {
      const asg = await calm.all(c, '/calm-testmanagement-testplans/v1/TestCaseAssignments?$top=5000', 'SAP Cloud ALM Test Plans');
      const mine = asg.filter(a => Object.entries(a).some(([f, v]) => v === uuid && !/testcase/i.test(f)));
      ids = [...new Set(mine.map(a => { const e = Object.entries(a).find(([f, v]) => /testcase/i.test(f) && isUuid(v)); return e && e[1]; }).filter(Boolean))];
      if (!ids.length) throw new Error(`Test plan “${item.title}” has no test cases assigned in Cloud ALM.`);
    }
    const cases = []; for (const id of ids) { const tc = await calm.testCase(c, id); if (tc.steps.length) cases.push(tc); }
    if (!cases.length) throw new Error(`The test cases in “${item.title}” have no activities or actions to import.`);
    return { ...item, cases };
  },
  async publish() { throw new Error('Publishing to SAP Cloud ALM isn’t available yet. Use the Word document or another tool.'); }
};
const TOOLS = { ado, jira, zephyr, xray, calm };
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
module.exports = { handle, _test: { ado, jira, calm, storyFrom, strip, adf } };
