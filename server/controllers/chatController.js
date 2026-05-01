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
const { evaluateFraud } = require('../services/fraudDetectionService');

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

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'userId is required.',
      });
    }

    console.log(`[Chat] Query for userId ${userId}, policy ${policyId}: "${message.substring(0, 80)}..."`);

    // ---------------------------------------------------------------
    // 1. Fetch all policies for the session
    // ---------------------------------------------------------------
    let session = null;
    let currentSessionId = sessionId || null;
    let policyIds = [policyId];

    try {
      if (sessionId) {
        session = await ClaimSession.findById(sessionId);
        if (session && session.policyIds && session.policyIds.length > 0) {
          policyIds = session.policyIds;
        }
      }
    } catch (sessionError) {
      console.error(`[Chat] Session fetch failed: ${sessionError.message}`);
    }

    const policies = await Policy.find({ _id: { $in: policyIds } });
    if (policies.length === 0) {
      console.warn(`[Chat] No policies found for IDs: ${policyIds.join(', ')}`);
    }

    // Determine representative policy for LLM extraction hints (favor the one with metadata)
    const primaryPolicy = policies.find(p => p.structuredMetadata?.insuranceType) || policies[0];
    const structuredMetadata = primaryPolicy?.structuredMetadata || null;

    // Determine insurance type and required fields for LLM extraction
    const insuranceType = structuredMetadata?.insuranceType || 'unknown';
    const requiredFields = REQUIRED_FIELDS[insuranceType] || ['claimType', 'claimAmount', 'incidentDate'];

    // ---------------------------------------------------------------
    // 2. Find or create ClaimSession
    // ---------------------------------------------------------------
    try {
      // Auto-create session on first message if none exists
      if (!session) {
        session = await ClaimSession.create({
          userId,
          policyId: policyIds[0],
          policyIds: policyIds,
        });
        currentSessionId = session._id.toString();
        console.log(`[Chat] Created new session ${currentSessionId} for userId ${userId}`);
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
    // 3. Extract inputs & Retrieve RAG context in parallel
    // ---------------------------------------------------------------
    const [extractionResult, ragResult] = await Promise.allSettled([
      extractClaimInputs(message, insuranceType, requiredFields, alreadyCollected),
      retrieveRelevantChunks(policyIds, message, 5)
    ]);

    const { extractedFields, followUpQuestion } = extractionResult.status === 'fulfilled' 
      ? extractionResult.value 
      : { extractedFields: {}, followUpQuestion: null };
      
    if (extractionResult.status === 'rejected') {
      console.error(`[Chat] Extraction rejected: ${extractionResult.reason?.message}`);
    }
    
    let retrievedChunks = [];
    if (ragResult.status === 'fulfilled') {
      retrievedChunks = ragResult.value;
      console.log(`[Chat] Retrieved ${retrievedChunks.length} chunks from ${policyIds.length} policies`);
    } else {
      console.error(`[Chat] RAG retrieval rejected: ${ragResult.reason?.message}`);
    }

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
    // 4. Call ruleEngineService.evaluateClaim() for ALL policies
    // ---------------------------------------------------------------
    let bestEvaluation = null;
    
    // Build claim data from session's accumulated inputs
    const claimData = {};
    if (session && session.collectedInputs) {
      for (const [key, value] of session.collectedInputs) {
        claimData[key] = value;
      }
    } else {
      Object.assign(claimData, extractedFields);
    }

    if (Object.keys(claimData).length > 0) {
      for (const p of policies) {
        if (p.structuredMetadata && p.structuredMetadata.insuranceType) {
          try {
            const evaluation = evaluateClaim(
              p.structuredMetadata.insuranceType,
              p.structuredMetadata,
              claimData
            );
            
            // Pick the "best" evaluation
            if (!bestEvaluation || 
                (evaluation.status === 'Eligible' && bestEvaluation.status !== 'Eligible') ||
                (evaluation.status === 'Needs Review' && bestEvaluation.status === 'Not Eligible') ||
                (evaluation.confidenceScore > bestEvaluation.confidenceScore && evaluation.status === bestEvaluation.status)) {
              bestEvaluation = evaluation;
              bestEvaluation.policyId = p._id;
            }
          } catch (ruleError) {
            console.error(`[Chat] Rule evaluation failed for policy ${p._id}: ${ruleError.message}`);
          }
        }
      }
    }

    const ruleEvaluation = bestEvaluation;
    if (ruleEvaluation) {
      console.log(`[Chat] Best rule evaluation: ${ruleEvaluation.status} (from policy ${ruleEvaluation.policyId})`);
      
      // 5. Store ruleEvaluation in ClaimSession
      if (session) {
        session.ruleEvaluation = ruleEvaluation;
        session.conversationStage = ruleEvaluation.missingInputs.length > 0 ? 'gathering_info' : 'evaluating';
        if (ruleEvaluation.status === 'Eligible' || ruleEvaluation.status === 'Not Eligible') {
          session.conversationStage = 'completed';
          
          // 5.1 Run Fraud Detection
          try {
            // Get user history for anomaly detection
            let previousClaimsCount = 0;
            let totalClaimsThisYear = 0;
            let historicalAmounts = [];
            
            if (userId) {
              const oneYearAgo = new Date();
              oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
              const userSessions = await ClaimSession.find({
                userId,
                createdAt: { $gte: oneYearAgo },
                _id: { $ne: session._id }
              }).lean();
              
              totalClaimsThisYear = userSessions.length;
              if (claimData.claimAmount) {
                previousClaimsCount = userSessions.filter(s => {
                  const prevAmount = s.collectedInputs?.claimAmount || 0;
                  const diff = Math.abs(Number(prevAmount) - Number(claimData.claimAmount));
                  return diff / Number(claimData.claimAmount) < 0.2;
                }).length;
              }
              historicalAmounts = userSessions
                .map(s => Number(s.collectedInputs?.claimAmount || 0))
                .filter(n => n > 0);
            }

            const activePolicy = policies.find(p => p._id.toString() === ruleEvaluation.policyId.toString());
            
            const fraudResult = evaluateFraud({
              claimAmount: Number(claimData.claimAmount) || 0,
              insuranceType: activePolicy?.structuredMetadata?.insuranceType || 'generic',
              description: Object.values(claimData).join(' '),
              policyStartDate: activePolicy?.structuredMetadata?.policyStartDate || activePolicy?.createdAt,
              claimDate: claimData.incidentDate || new Date().toISOString(),
              previousClaimsCount,
              totalClaimsThisYear,
              historicalAmounts
            });
            
            session.fraudAnalysis = fraudResult;
            ruleEvaluation.fraudRisk = fraudResult.riskLevel; // attach to response
            console.log(`[Chat] Fraud Check complete: Score ${fraudResult.fraudScore}, Risk ${fraudResult.riskLevel}`);
          } catch (fraudErr) {
            console.error(`[Chat] Fraud analysis failed: ${fraudErr.message}`);
          }
        }
        await session.save();
      }

      // 5b. Save EligibilityResult to MongoDB asynchronously
      try {
        EligibilityResult.create({
          sessionId: currentSessionId,
          policyId: ruleEvaluation.policyId,
          eligible: ruleEvaluation.status === 'Eligible',
          criteria: ruleEvaluation.reasons.concat(ruleEvaluation.satisfiedCriteria).map((r) => ({
            rule: r,
            passed: !r.toLowerCase().includes('not covered') && !r.toLowerCase().includes('exceeds') && !r.toLowerCase().includes('within the waiting') && !r.toLowerCase().includes('not explicitly covered'),
            details: r,
          })),
          notes: ruleEvaluation.warnings.join('; ') || '',
        }).catch(err => console.error(`[Chat] Async EligibilityResult save failed: ${err.message}`));
      } catch (eligError) {
        console.error(`[Chat] EligibilityResult prep failed: ${eligError.message}`);
      }
    }

    // ---------------------------------------------------------------
    // 6. Generate AI response via Cohere (with rule evaluation context)
    // ---------------------------------------------------------------
    let aiReply;
    try {
      aiReply = await generateResponse(message, retrievedChunks, ruleEvaluation);
    } catch (llmError) {
      console.error(`[Chat] LLM generation failed: ${llmError.message}`);
      aiReply = 'I apologize, but I am currently unable to generate a detailed response due to high demand on the AI service. Please try again in a moment. Your claim data has been recorded.';
    }

    // ---------------------------------------------------------------
    // 7. Prepend follow-up question if there are missing inputs
    // ---------------------------------------------------------------
    if (followUpQuestion && ruleEvaluation && ruleEvaluation.status === 'Insufficient Data') {
      aiReply = `${followUpQuestion}\n\n${aiReply}`;
    }

    // ---------------------------------------------------------------
    // 8. Save messages to MongoDB asynchronously
    // ---------------------------------------------------------------
    if (currentSessionId) {
      ChatMessage.create([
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
      ]).catch(saveError => {
        console.error(`[Chat] Async save messages failed: ${saveError.message}`);
      });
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
