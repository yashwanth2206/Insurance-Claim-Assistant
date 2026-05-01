/**
 * OpenRouter Service — LLM via meta-llama/llama-3.3-70b-instruct:free
 *
 * Replaces Gemini. Uses OpenRouter's OpenAI-compatible chat completions API.
 * All prompt logic lives here — controller stays clean.
 */

const axios = require('axios');

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MODEL = 'meta-llama/llama-3.3-70b-instruct:free';

// ---------------------------------------------------------------------------
// Build the system + user prompt
// ---------------------------------------------------------------------------
const buildMessages = (userPrompt, retrievedChunks = [], ruleEvaluation = null) => {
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

  const systemPrompt = `You are an expert Insurance Claim Assistant. Your job is to help users understand their insurance policies and evaluate claim eligibility based on the policy documents they have uploaded.

Use the following policy document excerpts as context to answer the user's question. If the context does not contain enough information to answer, say so honestly — do not make up information.

—— POLICY CONTEXT ——
${contextBlock}
—— END CONTEXT ——${ruleBlock}

Provide a clear, helpful, and accurate response. Reference specific policy terms when applicable.`;

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];
};

// ---------------------------------------------------------------------------
// JSON-only extraction prompt (used by policyMetadataExtractor)
// ---------------------------------------------------------------------------
const buildExtractionMessages = (policyText) => {
  return [
    {
      role: 'system',
      content: `You are an expert insurance policy analyst. Extract structured metadata from the given policy text. Return ONLY valid JSON — no explanation, no markdown fences.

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
insuranceType must be one of the listed values. All numeric values as integers.`,
    },
    {
      role: 'user',
      content: `Policy Text:\n${policyText}`,
    },
  ];
};

// ---------------------------------------------------------------------------
// Core API call with retry on 429 (free-tier rate limiting)
// ---------------------------------------------------------------------------
const MAX_RETRIES = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const callOpenRouter = async (messages) => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is not set in .env');

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await axios.post(
        OPENROUTER_URL,
        {
          model: MODEL,
          messages,
          temperature: 0.3,
          max_tokens: 1024,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'http://localhost:5173',
            'X-Title': 'InsuranceClaimPro',
          },
          timeout: 60000,
        }
      );

      const text = response.data?.choices?.[0]?.message?.content;
      if (!text) throw new Error('OpenRouter returned an empty response');
      return text;
    } catch (error) {
      const status = error.response?.status;
      if (status === 429 && attempt < MAX_RETRIES) {
        const wait = attempt * 10000; // 10s, 20s, 30s
        console.warn(`[OpenRouter] Rate limited (429). Retrying in ${wait / 1000}s... (attempt ${attempt}/${MAX_RETRIES})`);
        await sleep(wait);
        continue;
      }
      throw error;
    }
  }
};

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/**
 * Generate a conversational AI response using RAG context + rule evaluation.
 * @param {string} userPrompt
 * @param {Object[]} retrievedChunks
 * @param {Object|null} ruleEvaluation
 * @returns {Promise<string>}
 */
const generateResponse = async (userPrompt, retrievedChunks = [], ruleEvaluation = null) => {
  try {
    const messages = buildMessages(userPrompt, retrievedChunks, ruleEvaluation);
    const text = await callOpenRouter(messages);
    console.log(`[OpenRouter] Response generated (${text.length} chars)`);
    return text;
  } catch (error) {
    console.error(`[OpenRouter] generateResponse failed: ${error.message}`);
    throw error;
  }
};

/**
 * Extract structured metadata JSON from policy text.
 * @param {string} policyText
 * @returns {Promise<string>} - Raw JSON string from LLM
 */
const extractMetadataJson = async (policyText) => {
  try {
    const messages = buildExtractionMessages(policyText);
    const text = await callOpenRouter(messages);
    console.log(`[OpenRouter] Metadata extraction returned ${text.length} chars`);
    return text;
  } catch (error) {
    console.error(`[OpenRouter] extractMetadataJson failed: ${error.message}`);
    throw error;
  }
};

module.exports = {
  generateResponse,
  extractMetadataJson,
};
