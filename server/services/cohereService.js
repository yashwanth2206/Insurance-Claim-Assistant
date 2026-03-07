/**
 * Cohere Service — LLM via Cohere Command R+
 *
 * Replaces OpenRouter. Uses Cohere's v1 chat API.
 * All prompt logic lives here — controller stays clean.
 */

const axios = require('axios');

const COHERE_URL = 'https://api.cohere.com/v1/chat';
const MODEL = 'command-r-08-2024';

// ---------------------------------------------------------------------------
// Build preamble (system prompt) and user message for Cohere v1 chat
// ---------------------------------------------------------------------------
const buildPrompt = (userPrompt, retrievedChunks = [], ruleEvaluation = null) => {
  const contextBlock = retrievedChunks.length
    ? retrievedChunks.map((c, i) => `[Context ${i + 1}]:\n${c.text}`).join('\n\n')
    : 'No relevant context was found for this query.';

  let ruleBlock = '';
  if (ruleEvaluation && ruleEvaluation.status) {
    ruleBlock = `

—— RULE ENGINE EVALUATION ——
Status: ${ruleEvaluation.status}
Reasons: ${(ruleEvaluation.reasons || []).join('; ') || 'None'}
Warnings: ${(ruleEvaluation.warnings || []).join('; ') || 'None'}
Missing Inputs: ${(ruleEvaluation.missingInputs || []).join(', ') || 'None'}
Confidence Score: ${ruleEvaluation.confidenceScore != null ? ruleEvaluation.confidenceScore.toFixed(2) : 'N/A'}
—— END EVALUATION ——

IMPORTANT: Explain the eligibility result clearly and professionally to the user.
Do NOT override the rule engine decision.
If the status is "Insufficient Data", ask the user for the missing inputs listed above.
If there are warnings, mention them as advisory notes.`;
  }

  const preamble = `You are an expert Insurance Claim Assistant. Your job is to help users understand their insurance policies and evaluate claim eligibility based on the policy documents they have uploaded.

Use the following policy document excerpts as context to answer the user's question. If the context does not contain enough information to answer, say so honestly — do not make up information.

—— POLICY CONTEXT ——
${contextBlock}
—— END CONTEXT ——${ruleBlock}

Provide a clear, helpful, and accurate response. Reference specific policy terms when applicable.`;

  return { preamble, message: userPrompt };
};

// ---------------------------------------------------------------------------
// Build extraction prompt for metadata JSON
// ---------------------------------------------------------------------------
const buildExtractionPrompt = (policyText) => {
  const preamble = `You are an expert insurance policy analyst. Extract structured metadata from the given policy text. Return ONLY valid JSON — no explanation, no markdown fences.

Required format:
{
  "insuranceType": "health | mobile | life | vehicle | other",
  "coverageItems": ["list of covered conditions or damages"],
  "exclusions": ["list of excluded conditions or damages"],
  "coverageLimit": number,
  "waitingPeriodDays": number,
  "claimDeadlineDays": number
}

Defaults if a field is missing: coverageLimit=0, waitingPeriodDays=0, claimDeadlineDays=30.
insuranceType must be one of the listed values. All numeric values as integers.`;

  return { preamble, message: `Policy Text:\n${policyText}` };
};

// ---------------------------------------------------------------------------
// Core API call with retry on 429
// ---------------------------------------------------------------------------
const MAX_RETRIES = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const callCohere = async (preamble, message) => {
  const apiKey = process.env.COHERE_API_KEY;
  if (!apiKey) throw new Error('COHERE_API_KEY is not set in .env');

  console.log('\n========== [Cohere] PROMPT SENT TO LLM ==========');
  console.log('[PREAMBLE / SYSTEM PROMPT]:');
  console.log(preamble);
  console.log('\n[USER MESSAGE]:');
  console.log(message);
  console.log('==================================================\n');

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await axios.post(
        COHERE_URL,
        {
          model: MODEL,
          message,
          preamble,
          temperature: 0.3,
          max_tokens: 1024,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 90000,
        }
      );

      const text = response.data?.text;
      if (!text) throw new Error('Cohere returned an empty response');
      return text;
    } catch (error) {
      const status = error.response?.status;
      if (status === 429 && attempt < MAX_RETRIES) {
        const wait = attempt * 5000;
        console.warn(`[Cohere] Rate limited (429). Retrying in ${wait / 1000}s... (attempt ${attempt}/${MAX_RETRIES})`);
        await sleep(wait);
        continue;
      }
      throw error;
    }
  }
};

// ---------------------------------------------------------------------------
// Build claim input extraction prompt
// ---------------------------------------------------------------------------
const buildClaimExtractionPrompt = (userMessage, insuranceType, requiredFields, alreadyCollected) => {
  const collectedSummary = Object.keys(alreadyCollected).length > 0
    ? `Already collected from previous messages:\n${Object.entries(alreadyCollected).map(([k, v]) => `  - ${k}: ${v}`).join('\n')}`
    : 'No fields have been collected yet.';

  const preamble = `You are a precise claim data extraction assistant. Your ONLY job is to extract structured claim information from the user's message and return strict JSON.

Insurance type: ${insuranceType || 'unknown'}
Required fields for this claim type: ${requiredFields.join(', ')}

${collectedSummary}

Instructions:
1. Extract ONLY the fields that appear in the user's CURRENT message. Do NOT repeat already-collected fields.
2. Use these exact field keys: claimType, claimAmount, incidentDate, diagnosis, deviceModel, beneficiary, vehicleNumber
3. For claimAmount, extract the numeric value as a string (e.g. "50000")
4. For incidentDate, normalize to YYYY-MM-DD format
5. For claimType, use short descriptive labels like: "hospitalization", "accidental damage", "theft", "collision", "cancer diagnosis", "death", "fire damage", "screen damage", etc.
6. After extraction, check which required fields are STILL missing (not in current extraction AND not in already-collected). If any are missing, generate a friendly, conversational follow-up question asking for those specific fields.
7. If ALL required fields are now satisfied (between already-collected and newly extracted), set followUpQuestion to null.

Return ONLY valid JSON — no explanation, no markdown fences. Format:
{
  "extractedFields": { "fieldName": "value", ... },
  "followUpQuestion": "string or null"
}

If the message contains no extractable claim data at all, return:
{
  "extractedFields": {},
  "followUpQuestion": "a question asking for claim details"
}`;

  return { preamble, message: userMessage };
};

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/**
 * Generate a conversational AI response using RAG context + rule evaluation.
 */
const generateResponse = async (userPrompt, retrievedChunks = [], ruleEvaluation = null) => {
  try {
    const { preamble, message } = buildPrompt(userPrompt, retrievedChunks, ruleEvaluation);
    const text = await callCohere(preamble, message);
    console.log(`[Cohere] Response generated (${text.length} chars)`);
    return text;
  } catch (error) {
    console.error(`[Cohere] generateResponse failed: ${error.message}`);
    throw error;
  }
};

/**
 * Extract structured metadata JSON from policy text.
 */
const extractMetadataJson = async (policyText) => {
  try {
    const { preamble, message } = buildExtractionPrompt(policyText);
    const text = await callCohere(preamble, message);
    console.log(`[Cohere] Metadata extraction returned ${text.length} chars`);
    return text;
  } catch (error) {
    console.error(`[Cohere] extractMetadataJson failed: ${error.message}`);
    throw error;
  }
};

/**
 * Extract structured claim inputs from a user's chat message using LLM.
 * @param {string} userMessage - The user's raw message
 * @param {string} insuranceType - e.g. 'health', 'mobile', 'life', 'vehicle'
 * @param {string[]} requiredFields - Fields needed for this insurance type
 * @param {Object} alreadyCollected - Previously collected inputs from session
 * @returns {Promise<string>} - Raw JSON string from LLM
 */
const extractClaimInputsFromMessage = async (userMessage, insuranceType, requiredFields, alreadyCollected = {}) => {
  try {
    const { preamble, message } = buildClaimExtractionPrompt(userMessage, insuranceType, requiredFields, alreadyCollected);
    const text = await callCohere(preamble, message);
    console.log(`[Cohere] Claim input extraction returned ${text.length} chars`);
    return text;
  } catch (error) {
    console.error(`[Cohere] extractClaimInputsFromMessage failed: ${error.message}`);
    throw error;
  }
};

module.exports = {
  generateResponse,
  extractMetadataJson,
  extractClaimInputsFromMessage,
};
