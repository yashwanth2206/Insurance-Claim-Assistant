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
    const { sessionId, policyId, userId } = req.body;
    console.log(`[Eligibility] Checking for userId: ${userId}, session: ${sessionId}`);

    // Validate required fields
    if (!sessionId || !policyId || !userId) {
      return res.status(400).json({
        success: false,
        message: 'sessionId, policyId, and userId are all required.',
      });
    }

    // 1. Fetch session and all associated policies
    const session = await ClaimSession.findById(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Claim session not found.',
      });
    }

    const policyIds = session.policyIds && session.policyIds.length > 0 
      ? session.policyIds 
      : [policyId];

    const policies = await Policy.find({ _id: { $in: policyIds } });
    if (policies.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Policies not found.',
      });
    }

    // 2. Build claim data from session's accumulated inputs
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

    // 3. Evaluate claim against all policies
    let bestEvaluation = null;
    let selectedPolicy = null;

    for (const p of policies) {
      const structuredMetadata = p.structuredMetadata;
      if (structuredMetadata && structuredMetadata.insuranceType) {
        const evaluation = evaluateClaim(
          structuredMetadata.insuranceType,
          structuredMetadata,
          claimData
        );
        
        if (!bestEvaluation || 
            (evaluation.status === 'Eligible' && bestEvaluation.status !== 'Eligible') ||
            (evaluation.status === 'Needs Review' && bestEvaluation.status === 'Not Eligible') ||
            (evaluation.confidenceScore > bestEvaluation.confidenceScore && evaluation.status === bestEvaluation.status)) {
          bestEvaluation = evaluation;
          selectedPolicy = p;
        }
      }
    }

    if (!bestEvaluation) {
      return res.status(422).json({
        success: false,
        message: 'No policies in this session have structured metadata for evaluation.',
      });
    }

    // 4. Update session with best evaluation
    session.ruleEvaluation = bestEvaluation;
    session.conversationStage = bestEvaluation.missingInputs.length > 0 ? 'gathering_info' : 'completed';
    await session.save();

    // 5. Save to EligibilityResult model
    const eligibilityResult = await EligibilityResult.create({
      sessionId,
      policyId: selectedPolicy._id,
      eligible: bestEvaluation.status === 'Eligible',
      criteria: bestEvaluation.reasons.concat(bestEvaluation.satisfiedCriteria).map((reason) => ({
        rule: reason.split(':')[0] || reason,
        passed: !reason.toLowerCase().includes('not') && !reason.toLowerCase().includes('exceeds'),
        details: reason,
      })),
      notes: `Confidence: ${bestEvaluation.confidenceScore.toFixed(2)} | Warnings: ${bestEvaluation.warnings.join('; ') || 'None'}`,
    });

    // 6. Return response
    res.status(200).json({
      success: true,
      data: {
        eligibilityResultId: eligibilityResult._id,
        sessionId,
        policyId: selectedPolicy._id,
        insuranceType: selectedPolicy.structuredMetadata.insuranceType,
        evaluation: bestEvaluation,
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
