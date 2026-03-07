/**
 * Chat Controller
 * Handles AI chat conversation with full pipeline:
 * Fetch policy → Extract claim inputs (LLM) → Update session → RAG retrieval → Rule evaluation → Cohere response
 */

const ChatMessage = require('../models/ChatMessage');
const ClaimSession = require('../models/ClaimSession');
const EligibilityResult = require('../models/EligibilityResult');
const Policy = require('../models/Policy');
const { retrieveRelevantChunks } = require('../services/ragService');
const { generateResponse } = require('../services/cohereService');
const { evaluateClaim, REQUIRED_FIELDS } = require('../services/ruleEngineService');
const { extractClaimInputs } = require('../services/claimInputExtractor');

// @desc    Send a message — extract inputs, evaluate rules, retrieve context, generate response
// @route   POST /api/chat
// @access  Public (will be protected in future)
const sendMessage = async (req, res, next) => {
  try {
    const { policyId, message, sessionId, userId } = req.body;

    // ---------------------------------------------------------------
    // Validate required fields
    // ---------------------------------------------------------------
    if (!message || message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Message is required.',
      });
    }

    if (!policyId) {
      return res.status(400).json({
        success: false,
        message: 'policyId is required. Please upload a policy document first.',
      });
    }

    console.log(`[Chat] Query for policy ${policyId}: "${message.substring(0, 80)}..."`);

    // ---------------------------------------------------------------
    // 1. Fetch Policy.structuredMetadata (needed for LLM extraction)
    // ---------------------------------------------------------------
    let policyDoc = null;
    let structuredMetadata = null;
    try {
      policyDoc = await Policy.findById(policyId);
      if (policyDoc) {
        structuredMetadata = policyDoc.structuredMetadata || null;
      }
    } catch (policyError) {
      console.error(`[Chat] Policy fetch failed: ${policyError.message}`);
    }

    // Determine insurance type and required fields for LLM extraction
    const insuranceType = structuredMetadata?.insuranceType || 'unknown';
    const requiredFields = REQUIRED_FIELDS[insuranceType] || ['claimType', 'claimAmount', 'incidentDate'];

    // ---------------------------------------------------------------
    // 2. Find or create ClaimSession
    // ---------------------------------------------------------------
    let session = null;
    let currentSessionId = sessionId || null;

    try {
      if (sessionId) {
        session = await ClaimSession.findById(sessionId);
      }

      // Auto-create session on first message if none exists
      if (!session) {
        session = await ClaimSession.create({
          userId: userId || '000000000000000000000000',
          policyId,
        });
        currentSessionId = session._id.toString();
        console.log(`[Chat] Created new session ${currentSessionId}`);
      }
    } catch (sessionError) {
      console.error(`[Chat] Session creation failed: ${sessionError.message}`);
    }

    // Build already-collected inputs from session
    const alreadyCollected = {};
    if (session && session.collectedInputs) {
      for (const [key, value] of session.collectedInputs) {
        alreadyCollected[key] = value;
      }
    }

    // ---------------------------------------------------------------
    // 3. Extract structured claim inputs via LLM (with regex fallback)
    // ---------------------------------------------------------------
    const { extractedFields, followUpQuestion } = await extractClaimInputs(
      message, insuranceType, requiredFields, alreadyCollected
    );
    console.log(`[Chat] Extracted inputs:`, Object.keys(extractedFields).length > 0 ? extractedFields : 'none');
    if (followUpQuestion) {
      console.log(`[Chat] Follow-up question: "${followUpQuestion}"`);
    }

    // Merge extracted inputs into session
    try {
      if (session && Object.keys(extractedFields).length > 0) {
        const currentInputs = session.collectedInputs || new Map();
        for (const [key, value] of Object.entries(extractedFields)) {
          currentInputs.set(key, value);
        }
        session.collectedInputs = currentInputs;
        session.conversationStage = 'gathering_info';
        await session.save();
        console.log(`[Chat] Updated session ${currentSessionId} with ${Object.keys(extractedFields).length} new inputs`);
      }
    } catch (sessionError) {
      console.error(`[Chat] Session update failed: ${sessionError.message}`);
    }

    // ---------------------------------------------------------------
    // 4. Call ruleEngineService.evaluateClaim()
    // ---------------------------------------------------------------
    let ruleEvaluation = null;
    if (structuredMetadata && structuredMetadata.insuranceType) {
      // Build claim data from session's accumulated inputs
      const claimData = {};
      if (session && session.collectedInputs) {
        for (const [key, value] of session.collectedInputs) {
          claimData[key] = value;
        }
      } else {
        Object.assign(claimData, extractedFields);
      }

      // Only evaluate if we have at least some claim data
      if (Object.keys(claimData).length > 0) {
        try {
          ruleEvaluation = evaluateClaim(
            structuredMetadata.insuranceType,
            structuredMetadata,
            claimData
          );
          console.log(`[Chat] Rule evaluation: ${ruleEvaluation.status} (confidence: ${ruleEvaluation.confidenceScore.toFixed(2)})`);

          // 5. Store ruleEvaluation in ClaimSession
          if (session) {
            session.ruleEvaluation = ruleEvaluation;
            session.conversationStage = ruleEvaluation.missingInputs.length > 0 ? 'gathering_info' : 'evaluating';
            if (ruleEvaluation.status === 'Eligible' || ruleEvaluation.status === 'Not Eligible') {
              session.conversationStage = 'completed';
            }
            await session.save();
          }

          // 5b. Save EligibilityResult to MongoDB
          try {
            await EligibilityResult.create({
              sessionId: currentSessionId,
              policyId,
              eligible: ruleEvaluation.status === 'Eligible',
              criteria: ruleEvaluation.reasons.map((r) => ({
                rule: r,
                passed: !r.toLowerCase().includes('not covered') && !r.toLowerCase().includes('exceeds') && !r.toLowerCase().includes('within the waiting'),
                details: r,
              })),
              notes: ruleEvaluation.warnings.join('; ') || '',
            });
            console.log(`[Chat] EligibilityResult saved for session ${currentSessionId}`);
          } catch (eligError) {
            console.error(`[Chat] EligibilityResult save failed: ${eligError.message}`);
          }
        } catch (ruleError) {
          console.error(`[Chat] Rule evaluation failed: ${ruleError.message}`);
        }
      }
    }

    // ---------------------------------------------------------------
    // 6. Retrieve relevant chunks from Pinecone (RAG)
    // ---------------------------------------------------------------
    let retrievedChunks = [];
    try {
      retrievedChunks = await retrieveRelevantChunks(policyId, message, 3);
      console.log(`[Chat] Retrieved ${retrievedChunks.length} relevant chunks`);
    } catch (retrievalError) {
      console.error(`[Chat] RAG retrieval failed: ${retrievalError.message}`);
      // Continue without context
    }

    // ---------------------------------------------------------------
    // 7. Generate AI response via Cohere (with rule evaluation context)
    // ---------------------------------------------------------------
    let aiReply;
    try {
      aiReply = await generateResponse(message, retrievedChunks, ruleEvaluation);
    } catch (llmError) {
      console.error(`[Chat] LLM generation failed: ${llmError.message}`);
      aiReply = 'I apologize, but I am currently unable to generate a detailed response due to high demand on the AI service. Please try again in a moment. Your claim data has been recorded.';
    }

    // ---------------------------------------------------------------
    // 7b. Prepend follow-up question if there are missing inputs
    // ---------------------------------------------------------------
    if (followUpQuestion && ruleEvaluation && ruleEvaluation.status === 'Insufficient Data') {
      aiReply = `${followUpQuestion}\n\n${aiReply}`;
    }

    // ---------------------------------------------------------------
    // 8. Save messages to MongoDB
    // ---------------------------------------------------------------
    if (currentSessionId) {
      try {
        await ChatMessage.create([
          {
            sessionId: currentSessionId,
            sender: 'user',
            content: message,
          },
          {
            sessionId: currentSessionId,
            sender: 'agent',
            content: aiReply,
          },
        ]);
      } catch (saveError) {
        console.error(`[Chat] Failed to save messages: ${saveError.message}`);
      }
    }

    // ---------------------------------------------------------------
    // 9. Return response
    // ---------------------------------------------------------------
    res.status(200).json({
      success: true,
      data: {
        response: aiReply,
        retrievedChunks: retrievedChunks.length,
        policyId,
        sessionId: currentSessionId || null,
        extractedInputs: Object.keys(extractedFields).length > 0 ? extractedFields : null,
        followUpQuestion: followUpQuestion || null,
        ruleEvaluation: ruleEvaluation || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get chat history for a session
// @route   GET /api/chat/:sessionId
// @access  Public (will be protected in future)
const getChatHistory = async (req, res, next) => {
  try {
    const { sessionId } = req.params;

    const messages = await ChatMessage.find({ sessionId })
      .sort({ timestamp: 1 })
      .lean();

    // Also fetch session data for context
    let sessionData = null;
    try {
      sessionData = await ClaimSession.findById(sessionId).lean();
    } catch (e) {
      // Non-critical
    }

    res.status(200).json({
      success: true,
      data: {
        sessionId,
        messages,
        count: messages.length,
        session: sessionData
          ? {
              collectedInputs: sessionData.collectedInputs || {},
              ruleEvaluation: sessionData.ruleEvaluation || null,
              conversationStage: sessionData.conversationStage || 'gathering_info',
            }
          : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendMessage,
  getChatHistory,
};
