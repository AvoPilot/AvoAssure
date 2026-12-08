/* A small stand-in for SAP Cloud ALM's APIs, used by t/calm.js. Shapes follow SAP's API (OData v4 { value: [...] }). */
const http = require('http');
const P1 = 'a1f0c2d4-1111-4b8e-9c11-000000000001', P2 = 'a1f0c2d4-2222-4b8e-9c11-000000000002';
const TP1 = 'b2e1d3c5-1111-4c9f-8d22-000000000011', TP2 = 'b2e1d3c5-2222-4c9f-8d22-000000000022';
const TC1 = 'c3d2e4f6-1111-4dab-9e33-000000000101', TC2 = 'c3d2e4f6-2222-4dab-9e33-000000000102';
const AC = n => `d4e3f5a7-0000-4ebc-8f44-0000000000${String(n).padStart(2, '0')}`;
const DATA = {
  projects: [{ id: P1, name: 'S/4HANA Order to Cash' }, { id: P2, name: 'Finance Close' }],
  plans: [{ uuid: TP1, displayId: 'TP-12', title: 'O2C regression – Release 2026.12', projectId: P1, statusCode: 'IN_PROGRESS' },
          { uuid: TP2, displayId: 'TP-40', title: 'Period-end close', projectId: P2, statusCode: 'NEW' }],
  assignments: [{ uuid: 'e5f4a6b8-0000-4fcd-9a55-000000000001', parent_ID: TP1, testCase_ID: TC1 }, { uuid: 'e5f4a6b8-0000-4fcd-9a55-000000000002', parent_ID: TP1, testCase_ID: TC2 }],
  cases: [{ uuid: TC1, displayId: 'TC-101', title: 'Create standard sales order', projectId: P1 }, { uuid: TC2, displayId: 'TC-102', title: 'Deliver and bill a sales order', projectId: P1 }],
  activities: [{ uuid: AC(1), parent_ID: TC1, title: 'Create the sales order', sequence: 1 }, { uuid: AC(2), parent_ID: TC1, title: 'Check the order', sequence: 2 }, { uuid: AC(3), parent_ID: TC2, title: 'Outbound delivery and billing', sequence: 1 }],
  actions: [
    { uuid: AC(11), parent_ID: AC(1), sequence: 2, title: 'Enter the header data', description: '<p>Order type OR, sales organization 1010, distribution channel 10, division 00, sold-to party 10100001</p>', expectedResult: 'Header data is accepted' },
    { uuid: AC(10), parent_ID: AC(1), sequence: 1, title: 'Open the Create Sales Orders app', description: '', expectedResult: 'The Create Sales Order screen opens' },
    { uuid: AC(12), parent_ID: AC(1), sequence: 3, title: 'Add item TG11 with quantity 10 and save', description: '', expectedResult: 'Sales order number is shown' },
    { uuid: AC(13), parent_ID: AC(2), sequence: 1, title: 'Open Manage Sales Orders and search for the order', description: '', expectedResult: 'The order shows status Open' },
    { uuid: AC(14), parent_ID: AC(3), sequence: 1, title: 'Create the outbound delivery for the order', description: '', expectedResult: 'Delivery is created' },
    { uuid: AC(15), parent_ID: AC(3), sequence: 2, title: 'Post goods issue and create the billing document', description: '', expectedResult: 'Billing document is created' }]
};
const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
function start(port, opts = {}) {
  const log = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'); log.push(req.method + ' ' + u.pathname + u.search);
    if (req.method === 'POST' && u.pathname === '/oauth/token') {
      const ok = req.headers.authorization === 'Basic ' + Buffer.from('sb-calm-client!b123:right-secret').toString('base64');
      return ok ? send(res, 200, { access_token: 'tok-123', token_type: 'bearer', expires_in: 43199 }) : send(res, 401, { error: 'unauthorized', error_description: 'Bad credentials' });
    }
    if (req.headers.authorization !== 'Bearer tok-123') return send(res, 401, { error: { message: 'Unauthorized' } });
    const f = u.searchParams.get('$filter'); let m = null;
    if (f) { m = f.match(/^(\w+) eq ([0-9a-f-]{36})$/); if (!m) return send(res, 400, { error: { message: 'Invalid filter: ' + f } }); }
    const by = (rows, field) => m ? rows.filter(r => r[m[1]] === m[2]) : rows;
    const p = u.pathname;
    if (p === '/api/calm-projects/v1/projects') return send(res, 200, DATA.projects);
    if (p === '/api/calm-testmanagement-testplans/v1/TestPlans') return opts.noPlans ? send(res, 403, { error: { message: 'Forbidden' } }) : send(res, 200, { value: DATA.plans });
    if (p === '/api/calm-testmanagement-testplans/v1/TestCaseAssignments') return send(res, 200, { value: DATA.assignments });
    if (p === '/api/calm-testmanagement/v1/ManualTestCases') return send(res, 200, { value: by(DATA.cases) });
    let mm = p.match(/^\/api\/calm-testmanagement\/v1\/ManualTestCases\/([0-9a-f-]{36})$/); if (mm) { const c = DATA.cases.find(x => x.uuid === mm[1]); return c ? send(res, 200, c) : send(res, 404, { error: { message: 'Not found' } }); }
    if (p === '/api/calm-testmanagement/v1/Activities') return send(res, 200, { value: by(DATA.activities) });
    if (p === '/api/calm-testmanagement/v1/Actions') return send(res, 200, { value: by(DATA.actions) });
    send(res, 404, { error: { message: 'No route ' + p } });
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r({ srv, log })));
}
module.exports = { start };
