/**
 * Eligibility Controller
 * Handles on-demand claim eligibility evaluation against policy rules.
 */

const ClaimSession = require('../models/ClaimSession');
const Policy = require('../models/Policy');
const EligibilityResult = require('../models/EligibilityResult');
const { evaluateClaim } = require('../services/ruleEngineService');

// @desc    Check claim eligibility against policy rules
// @route   POST /api/eligibility-check
// @access  Public (will be protected in future)
const checkEligibility = async (req, res, next) => {
  try {
    const { sessionId, policyId } = req.body;

    // Validate required fields
    if (!sessionId || !policyId) {
      return res.status(400).json({
        success: false,
        message: 'Both sessionId and policyId are required.',
      });
    }

    // 1. Fetch session and policy
    const session = await ClaimSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Claim session not found.',
      });
    }

    const policy = await Policy.findById(policyId);
    if (!policy) {
      return res.status(404).json({
        success: false,
        message: 'Policy not found.',
      });
    }

    const structuredMetadata = policy.structuredMetadata;
    if (!structuredMetadata || !structuredMetadata.insuranceType) {
      return res.status(422).json({
        success: false,
        message: 'Policy does not have structured metadata. Please re-upload or update the policy.',
      });
    }

    // 2. Build claim data from session's collected inputs
    const claimData = {};
    if (session.collectedInputs) {
      for (const [key, value] of session.collectedInputs) {
        claimData[key] = value;
      }
    }

    if (Object.keys(claimData).length === 0) {
      return res.status(422).json({
        success: false,
        message: 'No claim data has been collected yet. Please provide claim details via chat first.',
      });
    }

    // 3. Evaluate claim
    const evaluation = evaluateClaim(
      structuredMetadata.insuranceType,
      structuredMetadata,
      claimData
    );

    // 4. Update session with evaluation
    session.ruleEvaluation = evaluation;
    session.conversationStage = evaluation.missingInputs.length > 0 ? 'gathering_info' : 'completed';
    await session.save();

    // 5. Save to EligibilityResult model
    const eligibilityResult = await EligibilityResult.create({
      sessionId,
      policyId,
      eligible: evaluation.status === 'Eligible',
      criteria: evaluation.reasons.map((reason) => ({
        rule: reason.split(':')[0] || reason,
        passed: !reason.toLowerCase().includes('not') && !reason.toLowerCase().includes('exceeds'),
        details: reason,
      })),
      notes: `Confidence: ${evaluation.confidenceScore.toFixed(2)} | Warnings: ${evaluation.warnings.join('; ') || 'None'}`,
    });

    // 6. Return response
    res.status(200).json({
      success: true,
      data: {
        eligibilityResultId: eligibilityResult._id,
        sessionId,
        policyId,
        insuranceType: structuredMetadata.insuranceType,
        evaluation,
        collectedInputs: claimData,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  checkEligibility,
};
