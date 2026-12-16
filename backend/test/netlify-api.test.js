const test = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../netlify/functions/api');

test('the Netlify adapter serves the existing health endpoint', async () => {
  const result = await handler({
    httpMethod: 'GET',
    path: '/api/health',
    headers: {},
    requestContext: {},
  }, {});
  assert.equal(result.statusCode, 200);
  assert.deepEqual(JSON.parse(result.body), { success: true, data: { status: 'ok' } });
});
