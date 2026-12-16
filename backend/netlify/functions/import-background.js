process.env.NODE_ENV = 'production';
const { processJob } = require('../../services/netlify-import.service');
const controllers = require('../../controllers/imports.controller');

exports.handler = async (event) => {
  const body = JSON.parse(event.body || '{}');
  if (typeof body.id !== 'string') throw new Error('Identifiant d’import manquant.');
  await processJob(body.id, {
    performance: controllers.importPerformance,
    portefeuille: controllers.importPortefeuille,
    responsables: controllers.importResponsablesRanking,
    clients: controllers.importClientsRanking,
    encaissements: controllers.importEncaissements,
  });
};
