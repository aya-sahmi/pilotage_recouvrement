const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const originalLoad = Module._load;
const queries = [];
const removals = [];
let job;
let content = Buffer.from('workbook');
let processed = 0;
const bucket = {
  async createSignedUploadUrl() { return { data: { signedUrl: 'https://storage.example/upload' }, error: null }; },
  async download() { return { data: new Blob([content]), error: null }; },
  async remove(paths) { removals.push(paths); return { error: null }; },
};

Module._load = function (request, parent, isMain) {
  if (request === '@supabase/supabase-js') return { createClient: () => ({ storage: { from: () => bucket } }) };
  if (request === '../config/database' && parent.filename.endsWith('netlify-import.service.js')) {
    return {
      async query(sql, params) {
        queries.push({ sql, params });
        if (sql.includes('RETURNING *')) {
          if (!job || job.status !== 'uploading') return { rows: [] };
          job.status = 'processing';
          return { rows: [job] };
        }
        return { rows: [] };
      },
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { prepareUpload, processJob, MAX_FILE_SIZE } = require('../services/netlify-import.service');
Module._load = originalLoad;

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.SUPABASE_IMPORT_BUCKET = 'imports';

test('preparation validates size, type and extension', async () => {
  await assert.rejects(prepareUpload('performance', 'test.xlsx', MAX_FILE_SIZE + 1), { statusCode: 400 });
  await assert.rejects(prepareUpload('invalid', 'test.xlsx', 10), { statusCode: 400 });
  await assert.rejects(prepareUpload('performance', 'test.xls', 10), { statusCode: 400 });
  const result = await prepareUpload('performance', 'test.xlsx', MAX_FILE_SIZE);
  assert.match(result.id, /^[0-9a-f-]{36}$/);
  assert.equal(result.uploadUrl, 'https://storage.example/upload');
});

test('background import claims each job once, reports success and removes the file', async () => {
  queries.length = 0;
  removals.length = 0;
  job = { id: 'job-id', status: 'uploading', type: 'performance', file_name: 'test.xlsx', object_path: 'job.xlsx', file_size: content.length };
  const controllers = {
    async performance(req, res) {
      processed += 1;
      assert.deepEqual(req.file.buffer, content);
      res.json({ success: true, data: { stats: { importees: 1 }, ignoredRows: [] } });
    },
  };
  await processJob('job-id', controllers);
  await processJob('job-id', controllers);
  assert.equal(processed, 1);
  assert.ok(queries.some(({ sql }) => sql.includes("status = 'done'")));
  assert.deepEqual(removals, [['job.xlsx']]);
});

test('background import reports an invalid size and never invokes the controller', async () => {
  queries.length = 0;
  job = { id: 'job-id', status: 'uploading', type: 'performance', file_name: 'test.xlsx', object_path: 'job.xlsx', file_size: content.length + 1 };
  await processJob('job-id', { performance: assert.fail });
  const failure = queries.find(({ sql }) => sql.includes("status = 'failed'"));
  assert.match(failure.params[1], /taille/);
});
