const express = require('express');
const router = express.Router();
const { createSession, getSession, getUserSessions } = require('../controllers/sessionController');

// POST /api/session — Create new session
router.post('/', createSession);

// GET /api/session/:id — Get session by ID
router.get('/:id', getSession);

// GET /api/session/user/:userId — Get all sessions for a user
router.get('/user/:userId', getUserSessions);

module.exports = router;
