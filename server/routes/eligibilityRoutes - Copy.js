const express = require('express');
const router = express.Router();
const { checkEligibility } = require('../controllers/eligibilityController');

// POST /api/eligibility-check
router.post('/', checkEligibility);

module.exports = router;
