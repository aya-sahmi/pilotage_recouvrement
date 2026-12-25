const express = require('express');
const {
  getClassement,
  getEncaissementsClassement,
  getClientMonthlyHistoryController,
} = require('../controllers/classement.controller');

const router = express.Router();

router.get('/', getClassement);
router.get('/encaissements', getEncaissementsClassement);
router.get('/client-history', getClientMonthlyHistoryController);

module.exports = router;
