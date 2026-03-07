/**
 * Claim Input Extractor Service
 *
 * Extracts structured claim fields from a user's chat message
 * using Cohere LLM with a strict JSON extraction prompt.
 *
 * Falls back to regex/pattern matching if the LLM call fails
 * (rate limit, timeout, etc.) to maintain reliability.
 *
 * Returns: { extractedFields: {...}, followUpQuestion: string|null }
 */

const { extractClaimInputsFromMessage } = require('./cohereService');

// ---------------------------------------------------------------
// Valid field keys (for validation of LLM output)
// ---------------------------------------------------------------
const VALID_FIELD_KEYS = [
  'claimType', 'claimAmount', 'incidentDate',
  'diagnosis', 'deviceModel', 'beneficiary', 'vehicleNumber',
];

// ---------------------------------------------------------------
// LLM-based extraction (primary)
// ---------------------------------------------------------------

/**
 * Extract structured claim data from a user message using Cohere LLM.
 * @param {string} message - The user's raw chat message
 * @param {string} insuranceType - Policy's insurance type
 * @param {string[]} requiredFields - Required fields for this type
 * @param {Object} alreadyCollected - Previously collected inputs
 * @returns {Promise<{ extractedFields: Object, followUpQuestion: string|null }>}
 */
const extractClaimInputs = async (message, insuranceType = 'unknown', requiredFields = [], alreadyCollected = {}) => {
  if (!message || message.trim().length === 0) {
    return { extractedFields: {}, followUpQuestion: null };
  }

  try {
    // Call Cohere LLM for extraction
    let rawText = await extractClaimInputsFromMessage(message, insuranceType, requiredFields, alreadyCollected);
    rawText = rawText.trim();

    // Strip markdown fences if present
    rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (parseError) {
      console.error(`[Claim Extractor] JSON parse failed: ${parseError.message}`);
      console.error(`[Claim Extractor] Raw LLM output: ${rawText.substring(0, 300)}`);
      // Fall back to regex
      return extractClaimInputsRegex(message);
    }

    // Validate the response shape
    const result = validateLLMResponse(parsed);

    console.log(`[Claim Extractor] LLM extracted ${Object.keys(result.extractedFields).length} fields`);
    if (result.followUpQuestion) {
      console.log(`[Claim Extractor] Follow-up question: "${result.followUpQuestion}"`);
    }

    return result;
  } catch (error) {
    console.error(`[Claim Extractor] LLM extraction failed: ${error.message}. Falling back to regex.`);
    return extractClaimInputsRegex(message);
  }
};

// ---------------------------------------------------------------
// Validate and sanitize LLM response
// ---------------------------------------------------------------

/**
 * Validate and sanitize the LLM extraction response.
 * @param {Object} data - Parsed JSON from LLM
 * @returns {{ extractedFields: Object, followUpQuestion: string|null }}
 */
const validateLLMResponse = (data) => {
  const result = {
    extractedFields: {},
    followUpQuestion: null,
  };

  if (!data || typeof data !== 'object') {
    return result;
  }

  // Validate extractedFields
  if (data.extractedFields && typeof data.extractedFields === 'object') {
    for (const [key, value] of Object.entries(data.extractedFields)) {
      // Only keep valid field keys with non-empty string values
      if (VALID_FIELD_KEYS.includes(key) && value && typeof value === 'string' && value.trim().length > 0) {
        result.extractedFields[key] = value.trim();
      }
    }
  }

  // Validate followUpQuestion
  if (data.followUpQuestion && typeof data.followUpQuestion === 'string' && data.followUpQuestion.trim().length > 0) {
    result.followUpQuestion = data.followUpQuestion.trim();
  }

  return result;
};

// ---------------------------------------------------------------
// Regex-based fallback extraction
// ---------------------------------------------------------------

/**
 * Extract structured claim data using regex/pattern matching.
 * Used as fallback when LLM extraction fails.
 * @param {string} message - The user's raw chat message
 * @returns {{ extractedFields: Object, followUpQuestion: string|null }}
 */
const extractClaimInputsRegex = (message) => {
  if (!message || message.trim().length === 0) {
    return { extractedFields: {}, followUpQuestion: null };
  }

  const inputs = {};

  // Claim Type detection
  const claimTypePatterns = [
    { pattern: /(?:cancer|carcinoma|cis|tumor|tumour|oncology|malignant|benign)/i, value: 'cancer diagnosis' },
    { pattern: /(?:critical[\s-]*illness|terminal|life[\s-]*threatening)/i, value: 'critical illness' },
    { pattern: /(?:hospitalization|hospital|surgery|operation)/i, value: 'hospitalization' },
    { pattern: /(?:accident(?:al)?[\s-]*damage|broken|cracked|damaged)/i, value: 'accidental damage' },
    { pattern: /(?:theft|stolen|lost|missing)/i, value: 'theft' },
    { pattern: /(?:screen[\s-]*(?:damage|crack|replace))/i, value: 'screen damage' },
    { pattern: /(?:death|demise|passed away|deceased)/i, value: 'death' },
    { pattern: /(?:collision|crash|hit)/i, value: 'collision' },
    { pattern: /(?:flood|earthquake|natural|calamity|storm)/i, value: 'natural calamity' },
    { pattern: /(?:fire|burn)/i, value: 'fire damage' },
    { pattern: /(?:consult|checkup|check-up|opd|outpatient)/i, value: 'consultation' },
    { pattern: /(?:dental)/i, value: 'dental' },
    { pattern: /(?:maternity|pregnancy)/i, value: 'maternity' },
  ];

  for (const { pattern, value } of claimTypePatterns) {
    if (pattern.test(message)) {
      inputs.claimType = value;
      break;
    }
  }

  // Claim Amount detection
  const amountMatch = message.match(
    /(?:amount|claim|cost|bill|expense|rs\.?|inr|₹)\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)/i
  ) || message.match(
    /([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|rs|inr|₹)/i
  ) || message.match(
    /\b(\d{4,})\b/
  );

  if (amountMatch) {
    const cleaned = amountMatch[1].replace(/,/g, '');
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) {
      inputs.claimAmount = num.toString();
    }
  }

  // Incident Date detection
  const datePatterns = [
    /(\d{4}-\d{2}-\d{2})/,
    /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/,
    /(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*,?\s*\d{2,4})/i,
    /(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s*\d{2,4})/i,
  ];

  for (const pattern of datePatterns) {
    const match = message.match(pattern);
    if (match) {
      const parsed = new Date(match[0]);
      if (!isNaN(parsed.getTime())) {
        inputs.incidentDate = parsed.toISOString().split('T')[0];
        break;
      }
      const parts = match[0].split(/[\/\-]/);
      if (parts.length === 3) {
        const [d, m, y] = parts;
        const alt = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
        if (!isNaN(alt.getTime())) {
          inputs.incidentDate = alt.toISOString().split('T')[0];
          break;
        }
      }
    }
  }

  // Diagnosis detection
  const diagnosisMatch = message.match(
    /(?:diagnosis|diagnosed|condition|illness|disease|ailment|treatment for|suffering from)[:\s]+([a-zA-Z\s]+?)(?:\.|,|$)/i
  );
  if (diagnosisMatch) {
    inputs.diagnosis = diagnosisMatch[1].trim().substring(0, 100);
  }

  // Device Model detection
  const deviceMatch = message.match(
    /(?:device|phone|model|handset|mobile)[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i
  );
  if (deviceMatch) {
    inputs.deviceModel = deviceMatch[1].trim().substring(0, 50);
  }

  // Vehicle Number detection
  const vehicleMatch = message.match(
    /(?:vehicle|car|bike|registration|reg)\s*(?:no|number|#)?[:\s]*([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{1,4})/i
  );
  if (vehicleMatch) {
    inputs.vehicleNumber = vehicleMatch[1].trim().toUpperCase();
  }

  // Beneficiary detection
  const beneficiaryMatch = message.match(
    /(?:beneficiary|nominee|next of kin)[:\s]+([a-zA-Z\s]+?)(?:\.|,|$)/i
  );
  if (beneficiaryMatch) {
    inputs.beneficiary = beneficiaryMatch[1].trim().substring(0, 100);
  }

  console.log(`[Claim Extractor] Regex fallback extracted ${Object.keys(inputs).length} fields`);

  return {
    extractedFields: inputs,
    followUpQuestion: null, // Regex fallback cannot generate follow-up questions
  };
};

module.exports = {
  extractClaimInputs,
  extractClaimInputsRegex,
};
