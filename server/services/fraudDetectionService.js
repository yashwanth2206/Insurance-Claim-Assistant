/**
 * Fraud Detection Service
 * Hybrid rule-based + anomaly detection for insurance claims
 * 
 * Analyzes:
 *   - Claim amount vs average for type
 *   - Duplicate claims by same user
 *   - Time gap between policy start and claim
 *   - Suspicious keywords in claim description
 *   - Claim frequency per user
 * 
 * Outputs:
 *   - fraudScore (0–100)
 *   - riskLevel ('Low' | 'Medium' | 'High')
 *   - reasons: string[]
 *   - factors: string[]
 */

// ---------------------------------------------------------------------------
// Constants & Reference Data
// ---------------------------------------------------------------------------

/** Average claim amounts by insurance type (INR) */
const AVERAGE_CLAIM = {
  health:  75000,
  vehicle: 60000,
  mobile:  25000,
  life:    500000,
  generic: 50000,
};

/** Suspicious keywords that commonly appear in fraudulent claims */
const SUSPICIOUS_KEYWORDS = [
  'accidental', 'urgent', 'emergency', 'cash only', 'receipt lost',
  'no witnesses', 'similar incident', 'previous claim', 'undocumented',
  'overnight', 'sudden', 'convenient', 'just before', 'same day',
  'no documentation', 'missing records',
];

/** Claim frequency thresholds */
const FREQ_THRESHOLDS = { warn: 2, high: 4 }; // per 12 months

/** Waiting period risk thresholds (days) */
const WAIT_THRESHOLDS = { danger: 30, warn: 60 };

// ---------------------------------------------------------------------------
// Helper Utilities
// ---------------------------------------------------------------------------

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * Count suspicious keywords in a text string.
 * @param {string} text
 * @returns {string[]} matched keywords
 */
function findSuspiciousKeywords(text) {
  const lower = (text || '').toLowerCase();
  return SUSPICIOUS_KEYWORDS.filter((kw) => lower.includes(kw));
}

/**
 * Calculate days between two date strings.
 * Returns null if either date is invalid.
 */
function daysBetween(dateA, dateB) {
  const a = new Date(dateA);
  const b = new Date(dateB);
  if (isNaN(a) || isNaN(b)) return null;
  return Math.abs(Math.floor((b - a) / (1000 * 60 * 60 * 24)));
}

// ---------------------------------------------------------------------------
// Rule-Based Checks
// ---------------------------------------------------------------------------

/**
 * Rule 1: Claim amount vs average
 */
function checkClaimAmount(claimAmount, insuranceType, factors, reasons) {
  let score = 0;
  const avg = AVERAGE_CLAIM[insuranceType] || AVERAGE_CLAIM.generic;
  const ratio = claimAmount / avg;

  if (ratio >= 4) {
    score += 30;
    reasons.push(`Claim amount (₹${claimAmount.toLocaleString()}) is ${ratio.toFixed(1)}x the average for ${insuranceType} claims (avg ₹${avg.toLocaleString()})`);
  } else if (ratio >= 2.5) {
    score += 18;
    factors.push(`Claim amount is ${ratio.toFixed(1)}x above average — may warrant review`);
  } else if (ratio >= 1.5) {
    score += 8;
    factors.push(`Claim amount slightly above average for ${insuranceType} insurance`);
  }
  return score;
}

/**
 * Rule 2: Duplicate claims detection
 */
function checkDuplicateClaims(previousClaimsCount, factors, reasons) {
  let score = 0;
  if (previousClaimsCount >= 2) {
    score += 25;
    reasons.push(`${previousClaimsCount} similar claims detected for same user in recent period (potential duplicate)`);
  } else if (previousClaimsCount === 1) {
    score += 10;
    factors.push('One similar claim found for this user — checking for duplication');
  }
  return score;
}

/**
 * Rule 3: Time gap between policy start and claim date
 */
function checkPolicyAge(policyStartDate, claimDate, factors, reasons) {
  let score = 0;
  const days = daysBetween(policyStartDate, claimDate);
  if (days === null) return 0;

  if (days <= WAIT_THRESHOLDS.danger) {
    score += 25;
    reasons.push(`Policy was only ${days} days old at the time of claim (suspiciously early — possible pre-planned fraud)`);
  } else if (days <= WAIT_THRESHOLDS.warn) {
    score += 12;
    factors.push(`Claim filed ${days} days after policy activation — relatively early`);
  }
  return score;
}

/**
 * Rule 4: Suspicious keywords in claim description
 */
function checkDescription(description, factors, reasons) {
  let score = 0;
  const matched = findSuspiciousKeywords(description);

  if (matched.length >= 3) {
    score += 20;
    reasons.push(`Claim description contains ${matched.length} suspicious keywords: "${matched.join('", "')}"`);
  } else if (matched.length > 0) {
    score += matched.length * 5;
    factors.push(`Description contains flagged term(s): "${matched.join('", "')}"`);
  }
  return score;
}

/**
 * Rule 5: Claim frequency anomaly
 */
function checkClaimFrequency(totalClaimsThisYear, factors, reasons) {
  let score = 0;
  if (totalClaimsThisYear >= FREQ_THRESHOLDS.high) {
    score += 20;
    reasons.push(`User has filed ${totalClaimsThisYear} claims this year — high frequency indicating possible abuse`);
  } else if (totalClaimsThisYear >= FREQ_THRESHOLDS.warn) {
    score += 8;
    factors.push(`User has filed ${totalClaimsThisYear} claims this year — slightly elevated frequency`);
  }
  return score;
}

// ---------------------------------------------------------------------------
// Anomaly Detection
// ---------------------------------------------------------------------------

/**
 * Simple statistical anomaly check.
 * Compares claim amount to historical claims for same user/type.
 * @param {number} claimAmount
 * @param {number[]} historicalAmounts - previous claim amounts for this user
 */
function anomalyDetection(claimAmount, historicalAmounts, factors) {
  let score = 0;
  if (!historicalAmounts || historicalAmounts.length < 2) return 0;

  const mean = historicalAmounts.reduce((a, b) => a + b, 0) / historicalAmounts.length;
  const variance = historicalAmounts.reduce((sum, x) => sum + Math.pow(x - mean, 2), 0) / historicalAmounts.length;
  const stdDev = Math.sqrt(variance);

  if (stdDev > 0) {
    const zScore = Math.abs((claimAmount - mean) / stdDev);
    if (zScore > 3) {
      score += 15;
      factors.push(`Anomaly detected: claim amount is ${zScore.toFixed(1)} standard deviations from user's historical average`);
    } else if (zScore > 2) {
      score += 7;
      factors.push(`Claim amount is statistically unusual compared to this user's history`);
    }
  }
  return score;
}

// ---------------------------------------------------------------------------
// Master Fraud Evaluation Function
// ---------------------------------------------------------------------------

/**
 * Evaluate fraud risk for an insurance claim.
 *
 * @param {Object} claimData
 * @param {number}   claimData.claimAmount        - Claim amount (INR)
 * @param {string}   claimData.insuranceType       - 'health' | 'vehicle' | 'mobile' | 'life'
 * @param {string}   claimData.description         - Claim description text
 * @param {string}   claimData.policyStartDate     - ISO date string
 * @param {string}   claimData.claimDate           - ISO date string (defaults to now)
 * @param {number}   claimData.previousClaimsCount - Duplicate claims found (0–N)
 * @param {number}   claimData.totalClaimsThisYear - Total claims by user this year
 * @param {number[]} claimData.historicalAmounts   - Previous claim amounts for anomaly detection
 *
 * @returns {{
 *   fraudScore: number,
 *   riskLevel: 'Low'|'Medium'|'High',
 *   reasons: string[],
 *   factors: string[],
 *   breakdown: Object
 * }}
 */
function evaluateFraud(claimData) {
  const {
    claimAmount = 0,
    insuranceType = 'generic',
    description = '',
    policyStartDate = null,
    claimDate = new Date().toISOString(),
    previousClaimsCount = 0,
    totalClaimsThisYear = 0,
    historicalAmounts = [],
  } = claimData;

  const reasons = [];
  const factors = [];
  let rawScore = 0;
  const breakdown = {};

  // Run all checks
  breakdown.amountScore     = checkClaimAmount(claimAmount, insuranceType.toLowerCase(), factors, reasons);
  breakdown.duplicateScore  = checkDuplicateClaims(previousClaimsCount, factors, reasons);
  breakdown.policyAgeScore  = checkPolicyAge(policyStartDate, claimDate, factors, reasons);
  breakdown.descScore       = checkDescription(description, factors, reasons);
  breakdown.frequencyScore  = checkClaimFrequency(totalClaimsThisYear, factors, reasons);
  breakdown.anomalyScore    = anomalyDetection(claimAmount, historicalAmounts, factors);

  rawScore = Object.values(breakdown).reduce((a, b) => a + b, 0);
  const fraudScore = clamp(Math.round(rawScore), 0, 100);

  const riskLevel = fraudScore < 35 ? 'Low' : fraudScore < 65 ? 'Medium' : 'High';

  console.log(`[FraudDetection] Score: ${fraudScore} | Risk: ${riskLevel} | Reasons: ${reasons.length} | Factors: ${factors.length}`);

  return { fraudScore, riskLevel, reasons, factors, breakdown };
}

module.exports = { evaluateFraud, findSuspiciousKeywords, AVERAGE_CLAIM };
