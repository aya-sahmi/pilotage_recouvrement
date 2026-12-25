const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');

const databasePath = require.resolve('../config/database');
const database = require(databasePath);
const originalPool = database.pool;
const fakePool = {};
database.pool = fakePool;
const { importPerformance } = require('../controllers/imports.controller');
database.pool = originalPool;

async function workbook(rows) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Classement');
  sheet.addRow(['Nom et Prenom', 'Encaissement', 'Commission', 'Objectif']);
  rows.forEach((row) => sheet.addRow(row));
  return book.xlsx.writeBuffer();
}

async function runImport(rows, managers, { failInsert = false, hasDependencies = false } = {}) {
  const queries = [];
  let released = false;
  fakePool.connect = async () => ({
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('SELECT id FROM gestionnaires')) {
        return { rows: managers[params[0]] ? [{ id: managers[params[0]] }] : [] };
      }
      if (sql.includes('AS has_dependencies')) return { rows: [{ has_dependencies: hasDependencies }] };
      if (sql.includes('INSERT INTO imports')) return { rows: [{ id: 42 }] };
      if (sql.includes('INSERT INTO performances') && failInsert) throw new Error('Insertion échouée');
      return { rows: [] };
    },
    release() { released = true; },
  });

  const req = { file: { originalname: 'classement.xlsx', buffer: await workbook(rows) } };
  let response;
  let error;
  await importPerformance(req, { json: (body) => { response = body; } }, (err) => { error = err; });
  return { queries, response, error, released };
}

test('performance import skips and reports unmatched rows with accurate counts', async () => {
  const result = await runImport([
    ['Gestionnaire Connu', 100, 20, 50],
    ['Gestionnaire Inconnu', 200, 30, 60],
  ], { 'gestionnaire connu': 7 });

  assert.ifError(result.error);
  assert.equal(result.response.data.stats.lignes, 2);
  assert.equal(result.response.data.stats.importees, 1);
  assert.equal(result.response.data.stats.erreurs, 1);
  assert.deepEqual(result.response.data.ignoredRows, [{ nomPrenom: 'Gestionnaire Inconnu', ligne: 3 }]);
  const log = result.queries.find(({ sql }) => sql.includes('INSERT INTO imports'));
  assert.deepEqual(log.params.slice(2, 5), [2, 1, 1]);
  const inserts = result.queries.filter(({ sql }) => sql.includes('INSERT INTO performances'));
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].params[0], 7);
  const statements = result.queries.map(({ sql }) => sql);
  const lock = statements.indexOf('LOCK TABLE imports IN EXCLUSIVE MODE');
  const removeRows = statements.findIndex((sql) => sql.includes('DELETE FROM performances'));
  const removeImports = statements.findIndex((sql) => sql === "DELETE FROM imports WHERE type_import = 'CLASSEMENT'");
  const insertImport = statements.findIndex((sql) => sql.includes('INSERT INTO imports'));
  assert.ok(lock > 0 && lock < removeRows && removeRows < removeImports && removeImports < insertImport);
  assert.match(statements[removeRows], /WHERE type_import = 'CLASSEMENT'/);
  assert.equal(result.queries.at(-1).sql, 'COMMIT');
  assert.equal(result.released, true);
});

test('performance import rejects an entirely unmatched workbook without saving an import', async () => {
  const result = await runImport([['Inconnu', 100, 20, 50]], {});

  assert.equal(result.error.statusCode, 400);
  assert.equal(result.error.error, 'NO_MATCHING_MANAGERS');
  assert.match(result.error.message, /2 \(Inconnu\)/);
  assert.equal(result.queries.some(({ sql }) => sql.includes('INSERT INTO imports')), false);
  assert.equal(result.queries.at(-1).sql, 'ROLLBACK');
  assert.equal(result.released, true);
});

test('performance import rolls back on a database insertion error', async () => {
  const result = await runImport([['Connu', 100, 20, 50]], { connu: 7 }, { failInsert: true });

  assert.equal(result.error.message, 'Insertion échouée');
  assert.ok(result.queries.some(({ sql }) => sql.includes('DELETE FROM performances')));
  assert.equal(result.queries.at(-1).sql, 'ROLLBACK');
  assert.equal(result.released, true);
});

test('performance import preserves imports linked to other data', async () => {
  const result = await runImport([['Connu', 100, 20, 50]], { connu: 7 }, { hasDependencies: true });

  assert.equal(result.error.statusCode, 409);
  assert.equal(result.error.error, 'IMPORT_HAS_DEPENDENCIES');
  assert.equal(result.queries.some(({ sql }) => sql.includes('DELETE FROM')), false);
  assert.equal(result.queries.at(-1).sql, 'ROLLBACK');
});
