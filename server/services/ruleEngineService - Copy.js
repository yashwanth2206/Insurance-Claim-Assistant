/**
 * Rule Engine Service — Multi-Insurance Claim Eligibility Evaluation
 *
 * Handles:
 * - Routing claim evaluation to insurance-type-specific evaluators
 * - Coverage match, exclusion check, waiting period, claim limit, deadline compliance
 * - Deterministic confidence scoring (starts at 1.0, deductions per rule)
 *
 * Supported insurance types: health, mobile, life, vehicle
 */

// ---------------------------------------------------------------------------
// Required fields per insurance type (used for missing-input detection)
// ---------------------------------------------------------------------------
const REQUIRED_FIELDS = {
  health: ['claimType', 'claimAmount', 'incidentDate', 'diagnosis'],
  mobile: ['claimType', 'claimAmount', 'incidentDate', 'deviceModel'],
  life: ['claimType', 'claimAmount', 'incidentDate', 'beneficiary'],
  vehicle: ['claimType', 'claimAmount', 'incidentDate', 'vehicleNumber'],
};

// ---------------------------------------------------------------------------
// Helper — clamp a number between min and max
// ---------------------------------------------------------------------------
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// ---------------------------------------------------------------------------
// Core evaluator — shared logic for all insurance types
// ---------------------------------------------------------------------------

/**
 * Run the 5-criteria evaluation common to all insurance types.
 * @param {Object} policyMeta - Policy.structuredMetadata
 * @param {Object} claimData  - Collected claim inputs (Map converted to object)
 * @param {string[]} requiredFields - Fields required for this insurance type
 * @returns {{ status, reasons, warnings, missingInputs, confidenceScore }}
 */
const runCoreEvaluation = (policyMeta, claimData, requiredFields) => {
  let confidenceScore = 1.0;
  const reasons = [];           // Only negative / failing checks
  const satisfiedCriteria = [];  // Positive / passing checks
  const warnings = [];
  const missingInputs = [];
  let status = 'Eligible';

  // ---------------------------------------------------------------
  // 0. Check for missing required inputs
  // ---------------------------------------------------------------
  for (const field of requiredFields) {
    if (!claimData[field] || claimData[field].toString().trim() === '') {
      missingInputs.push(field);
    }
  }

  if (missingInputs.length > 0) {
    // Only mark as Insufficient Data if more than half fields are missing
    // Otherwise, allow evaluation to proceed with warnings
    if (missingInputs.length > requiredFields.length / 2) {
      status = 'Insufficient Data';
      reasons.push(`Missing required fields: ${missingInputs.join(', ')}`);
      confidenceScore -= 0.2 * missingInputs.length;
    } else {
      warnings.push(`Some optional fields not provided: ${missingInputs.join(', ')}`);
      confidenceScore -= 0.1 * missingInputs.length;
    }
  }

  // If we don't even have basic data, return early
  if (missingInputs.length >= requiredFields.length) {
    return {
      status: 'Insufficient Data',
      reasons,
      satisfiedCriteria,
      warnings,
      missingInputs,
      confidenceScore: clamp(confidenceScore, 0, 1),
    };
  }

  // ---------------------------------------------------------------
  // A. Coverage match — is the claim type in coverageItems?
  // ---------------------------------------------------------------
  const claimType = (claimData.claimType || '').toLowerCase().trim();
  const coverageItems = (policyMeta.coverageItems || []).map((c) => c.toLowerCase().trim());

  if (claimType && coverageItems.length > 0) {
    // 1. Exact or partial string match
    let covered = coverageItems.some(
      (item) => item.includes(claimType) || claimType.includes(item)
    );

    // 2. Semantic/Keyword fallback (especially for health insurance)
    if (!covered) {
      const keywords = {
        'chemotherapy': ['cancer', 'oncology', 'radiotherapy'],
        'cancer': ['carcinoma', 'neoplasm', 'tumor', 'chemotherapy', 'oncology'],
        'delivery': ['maternity', 'pregnancy', 'childbirth'],
        'accident': ['injury', 'trauma', 'emergency'],
      };

      // Check if claimType or any coverage item contains related keywords
      for (const [key, synonyms] of Object.entries(keywords)) {
        if (claimType.includes(key) || synonyms.some(s => claimType.includes(s))) {
          if (coverageItems.some(item => item.includes(key) || synonyms.some(s => item.includes(s)))) {
            covered = true;
            status = 'Needs Review'; // Mark as Needs Review if it's a keyword match but not exact
            warnings.push(`Claim type "${claimData.claimType}" matched via related terms in policy.`);
            break;
          }
        }
      }
    }

    if (!covered) {
      status = 'Not Eligible';
      reasons.push(`Claim type "${claimData.claimType}" is not explicitly covered under this policy. Covered items: ${policyMeta.coverageItems.join(', ')}`);
    } else if (status !== 'Needs Review') {
      satisfiedCriteria.push(`Claim type "${claimData.claimType}" is covered under this policy.`);
    }
  }

  // ---------------------------------------------------------------
  // B. Exclusion match — is the claim type in exclusions?
  // ---------------------------------------------------------------
  const exclusions = (policyMeta.exclusions || []).map((e) => e.toLowerCase().trim());

  if (claimType && exclusions.length > 0) {
    const excluded = exclusions.some(
      (item) => item.includes(claimType) || claimType.includes(item)
    );
    if (excluded) {
      status = 'Not Eligible';
      confidenceScore -= 0.4;
      reasons.push(`Claim type "${claimData.claimType}" falls under a policy exclusion.`);
    }
  }

  // ---------------------------------------------------------------
  // C. Waiting period — days between policy start and incident > waitingPeriodDays
  // ---------------------------------------------------------------
  if (policyMeta.waitingPeriodDays > 0 && claimData.incidentDate) {
    const incidentDate = new Date(claimData.incidentDate);
    // Use actual policy start date if available, otherwise skip this check
    const policyStartStr = policyMeta.policyStartDate || policyMeta.createdAt;

    if (policyStartStr) {
      const policyStart = new Date(policyStartStr);
      const daysSinceStart = Math.floor((incidentDate - policyStart) / (1000 * 60 * 60 * 24));

      if (daysSinceStart >= 0 && daysSinceStart < policyMeta.waitingPeriodDays) {
        status = 'Not Eligible';
        reasons.push(`Claim is within the waiting period of ${policyMeta.waitingPeriodDays} days (${daysSinceStart} days since policy start).`);
      } else if (daysSinceStart >= policyMeta.waitingPeriodDays) {
        satisfiedCriteria.push(`Claim is past the ${policyMeta.waitingPeriodDays}-day waiting period.`);
      }
    } else {
      // No policy start date — can't evaluate waiting period, add a warning
      warnings.push(`Unable to verify waiting period — policy start date not available.`);
    }
  }

  // ---------------------------------------------------------------
  // D. Claim limit — claimAmount ≤ coverageLimit
  // ---------------------------------------------------------------
  const claimAmount = parseFloat(claimData.claimAmount);
  const coverageLimit = policyMeta.coverageLimit || 0;

  if (!isNaN(claimAmount) && coverageLimit > 0) {
    if (claimAmount > coverageLimit) {
      status = status === 'Eligible' ? 'Needs Review' : status;
      confidenceScore -= 0.1;
      warnings.push(`Claim amount (${claimAmount}) exceeds coverage limit (${coverageLimit}).`);
    } else if (claimAmount > coverageLimit * 0.8) {
      confidenceScore -= 0.1;
      warnings.push(`Claim amount (${claimAmount}) is near the coverage limit (${coverageLimit}).`);
    } else {
      satisfiedCriteria.push(`Claim amount (${claimAmount}) is within coverage limit (${coverageLimit}).`);
    }
  }

  // ---------------------------------------------------------------
  // E. Deadline compliance — days since incident < claimDeadlineDays
  // ---------------------------------------------------------------
  const claimDeadlineDays = policyMeta.claimDeadlineDays || 30;

  if (claimData.incidentDate) {
    const incidentDate = new Date(claimData.incidentDate);
    const daysSinceIncident = Math.floor((Date.now() - incidentDate.getTime()) / (1000 * 60 * 60 * 24));

    if (daysSinceIncident > claimDeadlineDays) {
      status = status === 'Eligible' ? 'Not Eligible' : status;
      reasons.push(`Claim filed ${daysSinceIncident} days after incident, exceeding the ${claimDeadlineDays}-day deadline.`);
    } else if (daysSinceIncident > claimDeadlineDays * 0.8) {
      confidenceScore -= 0.1;
      warnings.push(`Claim is close to the ${claimDeadlineDays}-day filing deadline (${daysSinceIncident} days since incident).`);
    } else {
      satisfiedCriteria.push(`Claim is within the ${claimDeadlineDays}-day filing deadline.`);
    }
  }

  return {
    status,
    reasons,
    satisfiedCriteria,
    warnings,
    missingInputs,
    confidenceScore: clamp(confidenceScore, 0, 1),
  };
};

// ---------------------------------------------------------------------------
// Insurance-type-specific evaluators
// ---------------------------------------------------------------------------

/**
 * Evaluate a health insurance claim.
 */
const evaluateHealthClaim = (policyMeta, claimData) => {
  const result = runCoreEvaluation(policyMeta, claimData, REQUIRED_FIELDS.health);

  // Health-specific: check if pre-existing condition
  if (claimData.diagnosis) {
    const exclusions = (policyMeta.exclusions || []).map((e) => e.toLowerCase());
    const diagLower = claimData.diagnosis.toLowerCase();
    if (exclusions.some((ex) => diagLower.includes(ex) || ex.includes(diagLower))) {
      result.status = 'Not Eligible';
      result.confidenceScore = clamp(result.confidenceScore - 0.4, 0, 1);
      result.reasons.push(`Diagnosis "${claimData.diagnosis}" matches a policy exclusion.`);
    }
  }

  return result;
};

/**
 * Evaluate a mobile insurance claim.
 */
const evaluateMobileClaim = (policyMeta, claimData) => {
  const result = runCoreEvaluation(policyMeta, claimData, REQUIRED_FIELDS.mobile);

  // Mobile-specific: accidental damage vs theft
  if (claimData.claimType) {
    const claimLower = claimData.claimType.toLowerCase();
    if (claimLower.includes('theft') || claimLower.includes('lost')) {
      result.warnings.push('Theft/loss claims may require a police report (FIR).');
    }
  }

  return result;
};

/**
 * Evaluate a life insurance claim.
 */
const evaluateLifeClaim = (policyMeta, claimData) => {
  const result = runCoreEvaluation(policyMeta, claimData, REQUIRED_FIELDS.life);

  // Life-specific: beneficiary required
  if (!claimData.beneficiary) {
    result.warnings.push('Beneficiary information is required for life insurance claims.');
  }

  return result;
};

/**
 * Evaluate a vehicle insurance claim.
 */
const evaluateVehicleClaim = (policyMeta, claimData) => {
  const result = runCoreEvaluation(policyMeta, claimData, REQUIRED_FIELDS.vehicle);

  // Vehicle-specific: accident vs natural calamity
  if (claimData.claimType) {
    const claimLower = claimData.claimType.toLowerCase();
    if (claimLower.includes('natural') || claimLower.includes('flood') || claimLower.includes('earthquake')) {
      result.warnings.push('Natural calamity claims may require additional documentation from authorities.');
    }
  }

  return result;
};

// ---------------------------------------------------------------------------
// Master evaluator — routes to the correct insurance-type evaluator
// ---------------------------------------------------------------------------

/**
 * Evaluate a claim based on insurance type, policy metadata, and collected claim data.
 * @param {string} insuranceType - 'health' | 'mobile' | 'life' | 'vehicle'
 * @param {Object} policyMetadata - Policy.structuredMetadata document
 * @param {Object} claimData - Collected claim inputs (key-value object)
 * @returns {{ status, reasons, warnings, missingInputs, confidenceScore }}
 */
const evaluateClaim = (insuranceType, policyMetadata, claimData) => {
  const type = (insuranceType || '').toLowerCase().trim();

  console.log(`[Rule Engine] Evaluating ${type} claim...`);

  const evaluators = {
    health: evaluateHealthClaim,
    mobile: evaluateMobileClaim,
    life: evaluateLifeClaim,
    vehicle: evaluateVehicleClaim,
  };

  const evaluator = evaluators[type];

  if (!evaluator) {
    console.warn(`[Rule Engine] Unknown insurance type: "${type}". Using generic evaluation.`);
    // Fall back to generic core evaluation with minimal required fields
    return runCoreEvaluation(policyMetadata, claimData, ['claimType', 'claimAmount', 'incidentDate']);
  }

  const result = evaluator(policyMetadata, claimData);

  console.log(`[Rule Engine] Result: ${result.status} (confidence: ${result.confidenceScore.toFixed(2)})`);

  return result;
};

module.exports = {
  evaluateClaim,
  evaluateHealthClaim,
  evaluateMobileClaim,
  evaluateLifeClaim,
  evaluateVehicleClaim,
  REQUIRED_FIELDS,
};
