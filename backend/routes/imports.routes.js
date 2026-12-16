const express = require('express');
const multer = require('multer');
const { prepareUpload, getJob } = require('../services/netlify-import.service');
const {
  importPerformance,
  importPortefeuille,
  importResponsablesRanking,
  importClientsRanking,
  importEncaissements,
  getImports,
  deleteImport,
} = require('../controllers/imports.controller');

const router = express.Router();
const maxFileSize = 300 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileSize },
  fileFilter: (req, file, cb) => {
    const allowed = ['.xlsx', '.xls', '.csv'];
    const extension = require('path').extname(file.originalname).toLowerCase();
    cb(null, allowed.includes(extension));
  },
});

router.get('/', getImports);
router.post('/upload', async (req, res, next) => {
  try {
    res.json({ success: true, data: await prepareUpload(req.body.type, req.body.name, req.body.size) });
  } catch (error) {
    next(error);
  }
});
router.get('/upload/:id', async (req, res, next) => {
  try {
    res.json({ success: true, data: await getJob(req.params.id) });
  } catch (error) {
    next(error);
  }
});
router.delete('/:source/:id', deleteImport);
router.post('/performance', upload.single('file'), importPerformance);
router.post('/portefeuille', upload.single('file'), importPortefeuille);
router.post('/responsables', upload.single('file'), importResponsablesRanking);
router.post('/clients', upload.single('file'), importClientsRanking);
router.post('/encaissements', upload.single('file'), importEncaissements);

module.exports = router;
