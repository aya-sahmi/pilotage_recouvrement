const test = require('node:test');
const assert = require('node:assert/strict');

const database = require('../config/database');
const originalPool = database.pool;
const originalQuery = database.query;
const fakePool = {};
database.pool = fakePool;
database.query = async () => ({ rows: [] });
const { persistRankingImport, persistEncaissementsImport } = require('../services/classement.service');
database.pool = originalPool;
database.query = originalQuery;

async function runImport(type, failInsert = false) {
  const queries = [];
  let released = false;
  fakePool.connect = async () => ({
    async query(sql) {
      queries.push(sql);
      if (failInsert && sql.includes(`INSERT INTO ${type === 'encaissements' ? 'encaissements (' : `classement_${type} (`}`)) {
        throw new Error('Insertion échouée');
      }
      if (sql.includes('RETURNING id')) return { rows: [{ id: 42 }] };
      return { rows: [] };
    },
    release() { released = true; },
  });
  let error;
  try {
    if (type === 'encaissements') {
      await persistEncaissementsImport({ fileName: 'nouveau.xlsx', rows: [{ date: '2026-12-01', montant: 1 }] });
    } else {
      await persistRankingImport({
        type,
        fileName: 'nouveau.xlsx',
        rows: [{ nomAffichage: 'Responsable', nom: 'Client', encaissement: 1, commission: 2, objectif: 3, commissionSrm: 2 }],
      });
    }
  } catch (caught) {
    error = caught;
  }
  return { queries, error, released };
}

for (const type of ['responsables', 'clients', 'encaissements']) {
  test(`${type} import replaces only its own previous imports`, async () => {
    const result = await runImport(type);
    assert.ifError(result.error);
    const parent = type === 'encaissements' ? 'encaissements_imports' : `classement_${type}_imports`;
    const child = type === 'encaissements' ? 'encaissements' : `classement_${type}`;
    const lock = result.queries.indexOf(`LOCK TABLE ${parent} IN EXCLUSIVE MODE`);
    const deleteRows = result.queries.findIndex((sql) => sql.startsWith(`DELETE FROM ${child}`));
    const deleteImports = result.queries.indexOf(`DELETE FROM ${parent}`);
    const insert = result.queries.findIndex((sql) => sql.includes(`INSERT INTO ${parent}`));
    assert.ok(lock > 0 && lock < deleteRows && deleteRows < deleteImports && deleteImports < insert);
    assert.equal(result.queries.at(-1), 'COMMIT');
    assert.equal(result.released, true);
  });

  test(`${type} import rolls back removal when insertion fails`, async () => {
    const result = await runImport(type, true);
    assert.equal(result.error.message, 'Insertion échouée');
    assert.ok(result.queries.some((sql) => sql.startsWith('DELETE FROM')));
    assert.equal(result.queries.at(-1), 'ROLLBACK');
    assert.equal(result.released, true);
  });
}
