const express = require('express');
const router = express.Router();
const { sendMessage, getChatHistory } = require('../controllers/chatController');

// POST /api/chat — Send a message
router.post('/', sendMessage);

// GET /api/chat/:sessionId — Get chat history
router.get('/:sessionId', getChatHistory);

module.exports = router;
