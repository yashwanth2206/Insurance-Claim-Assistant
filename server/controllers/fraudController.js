const { evaluateFraud } = require('../services/fraudDetectionService');
const ClaimSession = require('../models/ClaimSession');

/**
 * POST /api/fraud/analyze
 * Analyze a claim for fraud risk.
 */
async function analyzeClaim(req, res) {
  try {
    const {
      sessionId,
      claimAmount,
      insuranceType,
      description,
      policyStartDate,
      claimDate,
    } = req.body;

    if (!claimAmount || !insuranceType) {
      return res.status(400).json({
        success: false,
        message: 'claimAmount and insuranceType are required',
      });
    }

    // Try to look up user's previous claims for enriched analysis
    let previousClaimsCount = 0;
    let totalClaimsThisYear = 0;
    let historicalAmounts = [];

    if (sessionId) {
      try {
        const session = await ClaimSession.findById(sessionId).populate('policyId').lean();
        if (session?.userId) {
          const oneYearAgo = new Date();
          oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

          const userSessions = await ClaimSession.find({
            userId: session.userId,
            createdAt: { $gte: oneYearAgo },
            _id: { $ne: session._id },
          }).lean();

          totalClaimsThisYear = userSessions.length;

          // Duplicate detection: same claim type + similar amount range
          if (claimAmount) {
            previousClaimsCount = userSessions.filter((s) => {
              const prevAmount = s.claimInputs?.get?.('claimAmount') || 0;
              const diff = Math.abs(Number(prevAmount) - Number(claimAmount));
              return diff / Number(claimAmount) < 0.2; // within 20% of same amount
            }).length;
          }

          // Historical amounts for anomaly detection
          historicalAmounts = userSessions
            .map((s) => Number(s.claimInputs?.get?.('claimAmount') || 0))
            .filter((n) => n > 0);
        }
      } catch (lookupErr) {
        console.warn('[FraudController] Could not enrich with session data:', lookupErr.message);
      }
    }

    const result = evaluateFraud({
      claimAmount: Number(claimAmount),
      insuranceType,
      description,
      policyStartDate,
      claimDate: claimDate || new Date().toISOString(),
      previousClaimsCount,
      totalClaimsThisYear,
      historicalAmounts,
    });

    return res.status(200).json({
      success: true,
      data: {
        ...result,
        sessionId,
        analyzedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('[FraudController] Error:', err.message);
    return res.status(500).json({ success: false, message: 'Fraud analysis failed', error: err.message });
  }
}

/**
 * GET /api/fraud/reports
 * Return fraud summaries for all sessions belonging to the current user.
 */
async function getReports(req, res) {
  try {
    const userId = req.query.userId || req.headers['x-user-id'];
    const query = userId ? { userId } : {};

    const sessions = await ClaimSession.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('policyId', 'structuredMetadata')
      .lean();

    const reports = sessions
      .filter((s) => s.fraudAnalysis)
      .map((s) => ({
        sessionId: s._id,
        claimant: s.userId,
        claimType: `${s.policy?.structuredMetadata?.insuranceType || 'Unknown'} — ${s.claimInputs?.claimType || 'Claim'}`,
        claimAmount: Number(s.claimInputs?.claimAmount || 0),
        fraudScore: s.fraudAnalysis.fraudScore || 0,
        riskLevel: s.fraudAnalysis.riskLevel || 'Low',
        reasons: s.fraudAnalysis.reasons || [],
        factors: s.fraudAnalysis.factors || [],
        date: new Date(s.createdAt).toISOString().split('T')[0],
        timeline: s.fraudAnalysis.timeline || [],
      }));

    return res.status(200).json({ success: true, data: reports });
  } catch (err) {
    console.error('[FraudController] getReports error:', err.message);
    return res.status(500).json({ success: false, message: 'Could not fetch fraud reports' });
  }
}

module.exports = { analyzeClaim, getReports };
