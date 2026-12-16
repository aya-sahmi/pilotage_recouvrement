const { randomUUID } = require('crypto');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { query } = require('../config/database');

const MAX_FILE_SIZE = 50 * 1000 * 1000;
const IMPORT_TYPES = new Set(['performance', 'portefeuille', 'responsables', 'clients', 'encaissements']);

function storage() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.SUPABASE_IMPORT_BUCKET) {
    throw new Error('Configurez SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY et SUPABASE_IMPORT_BUCKET sur le backend.');
  }
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage.from(process.env.SUPABASE_IMPORT_BUCKET);
}

let tableReady;
function ensureJobsTable() {
  if (!tableReady) {
    tableReady = query(`CREATE TABLE IF NOT EXISTS netlify_import_jobs (
      id UUID PRIMARY KEY, type TEXT NOT NULL, file_name TEXT NOT NULL,
      object_path TEXT NOT NULL, file_size BIGINT NOT NULL,
      status TEXT NOT NULL, result JSONB, error_message TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      started_at TIMESTAMPTZ, finished_at TIMESTAMPTZ
    )`).catch((error) => {
      tableReady = null;
      throw error;
    });
  }
  return tableReady;
}

async function prepareUpload(type, name, size) {
  if (!IMPORT_TYPES.has(type) || typeof name !== 'string' || name.length > 255 ||
      path.extname(name).toLowerCase() !== '.xlsx' ||
      !Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE_SIZE) {
    const error = new Error('Sélectionnez un fichier .xlsx de 50 Mo maximum.');
    error.statusCode = 400;
    throw error;
  }
  await ensureJobsTable();
  const id = randomUUID();
  const objectPath = `${id}.xlsx`;
  const { data, error } = await storage().createSignedUploadUrl(objectPath);
  if (error) throw new Error(`Impossible de préparer le stockage : ${error.message}`);
  await query(
    `INSERT INTO netlify_import_jobs (id, type, file_name, object_path, file_size, status)
     VALUES ($1, $2, $3, $4, $5, 'uploading')`,
    [id, type, name, objectPath, size]
  );
  return { id, uploadUrl: data.signedUrl };
}

async function getJob(id) {
  await ensureJobsTable();
  const { rows } = await query(
    `SELECT status, result, error_message, started_at FROM netlify_import_jobs WHERE id::text = $1`,
    [id]
  );
  if (!rows.length) {
    const error = new Error('Import introuvable.');
    error.statusCode = 404;
    throw error;
  }
  const job = rows[0];
  if (job.status === 'processing' && Date.now() - new Date(job.started_at).getTime() > 16 * 60 * 1000) {
    return { status: 'unknown', error: 'Le traitement a dépassé son délai. Vérifiez l’historique avant de réessayer.' };
  }
  return { status: job.status, result: job.result, error: job.error_message };
}

async function processJob(id, controllers) {
  await ensureJobsTable();
  const { rows } = await query(
    `UPDATE netlify_import_jobs SET status = 'processing', started_at = NOW()
     WHERE id::text = $1 AND status = 'uploading' RETURNING *`,
    [id]
  );
  if (!rows.length) return;
  const job = rows[0];
  let bucket;
  let downloaded = false;
  try {
    bucket = storage();
    const { data, error } = await bucket.download(job.object_path);
    if (error) throw new Error(`Téléchargement de l’import impossible : ${error.message}`);
    const buffer = Buffer.from(await data.arrayBuffer());
    downloaded = true;
    if (buffer.length !== Number(job.file_size) || buffer.length > MAX_FILE_SIZE) {
      throw new Error('La taille du fichier transféré est invalide.');
    }

    let response;
    let controllerError;
    let statusCode = 200;
    await controllers[job.type](
      { file: { originalname: job.file_name, buffer } },
      { status(code) { statusCode = code; return this; }, json(value) { response = value; return this; } },
      (error) => { controllerError = error; }
    );
    if (controllerError) throw controllerError;
    if (!response || statusCode >= 400 || response.success === false) {
      throw new Error(response?.message || 'Le traitement de l’import a échoué.');
    }
    const result = { stats: response.data?.stats, ignoredRows: response.data?.ignoredRows || [] };
    await query(
      `UPDATE netlify_import_jobs SET status = 'done', result = $2, finished_at = NOW() WHERE id = $1`,
      [id, JSON.stringify(result)]
    );
  } catch (error) {
    console.error('Échec du traitement de l’import :', error);
    await query(
      `UPDATE netlify_import_jobs SET status = 'failed', error_message = $2, finished_at = NOW() WHERE id = $1`,
      [id, error.message]
    );
  } finally {
    if (downloaded) {
      const { error } = await bucket.remove([job.object_path]);
      if (error) console.error('Suppression du fichier temporaire impossible :', error.message);
    }
  }
}

module.exports = { prepareUpload, getJob, processJob, MAX_FILE_SIZE };
