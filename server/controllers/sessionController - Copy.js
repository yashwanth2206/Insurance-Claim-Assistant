/**
 * Session Controller
 * Handles claim session CRUD operations.
 */

const ClaimSession = require('../models/ClaimSession');

// @desc    Create a new claim session
// @route   POST /api/session
// @access  Public (will be protected in future)
const createSession = async (req, res, next) => {
  try {
    const { userId, policyId } = req.body;
    console.log(`[Session] Creating session for userId: ${userId}`);

    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }

    const session = await ClaimSession.create({
      userId,
      policyId,
    });

    res.status(201).json({
      success: true,
      data: session,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a session by ID
// @route   GET /api/session/:id
// @access  Public (will be protected in future)
const getSession = async (req, res, next) => {
  try {
    const session = await ClaimSession.findById(req.params.id).populate('policyId');

    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    res.status(200).json({ success: true, data: session });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all sessions for a user (populates policy data for dashboard)
// @route   GET /api/session/user/:userId
// @access  Public (will be protected in future)
const getUserSessions = async (req, res, next) => {
  try {
    const { userId } = req.params;
    console.log(`[Session] Fetching sessions for userId: ${userId}`);

    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }

    const sessions = await ClaimSession.find({ userId })
      .populate('policyId', 'fileName structuredMetadata fileType')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    // Reshape for frontend: flatten populated policy into a `policy` field
    const formatted = sessions.map((s) => ({
      _id: s._id,
      policy: s.policyId
        ? {
            fileName: s.policyId.fileName,
            structuredMetadata: s.policyId.structuredMetadata,
            fileType: s.policyId.fileType,
          }
        : null,
      conversationStage: s.conversationStage,
      ruleEvaluation: s.ruleEvaluation || null,
      messageCount: (s.messages || []).length,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));

    res.status(200).json({
      success: true,
      data: formatted,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSession,
  getSession,
  getUserSessions,
};
