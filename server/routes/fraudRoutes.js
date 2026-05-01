const express = require('express');
const router = express.Router();
const { analyzeClaim, getReports } = require('../controllers/fraudController');

// POST /api/fraud/analyze — Analyze a single claim for fraud
router.post('/analyze', analyzeClaim);

// GET  /api/fraud/reports — Get all fraud report summaries
router.get('/reports', getReports);

module.exports = router;
