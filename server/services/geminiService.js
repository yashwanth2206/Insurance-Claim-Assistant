/**
 * Gemini Service — Google Gemini LLM Integration
 *
 * Handles:
 * - Initializing the Gemini API client
 * - Building context-aware prompts from retrieved chunks
 * - Generating AI responses using gemini-2.0-flash
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');

let genAI = null;
let model = null;

/**
 * Initialize the Gemini API client.
 * @returns {Object} - Gemini generative model instance
 */
const initGemini = () => {
  if (model) return model;

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey || apiKey === 'your_gemini_api_key') {
    throw new Error('GEMINI_API_KEY is not configured. Please set it in .env');
  }

  genAI = new GoogleGenerativeAI(apiKey);
  model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

  console.log('[Gemini Service] Initialized with model: gemini-2.0-flash');
  return model;
};

/**
 * Build a context-enriched prompt by combining retrieved chunks with the user's question.
 * Optionally includes rule engine evaluation results.
 * @param {string} userPrompt - The user's original question
 * @param {Object[]} retrievedChunks - Array of { text, score, chunkIndex }
 * @param {Object|null} ruleEvaluation - Optional rule engine evaluation result
 * @returns {string} - Full prompt with context
 */
const buildPrompt = (userPrompt, retrievedChunks, ruleEvaluation = null) => {
  const contextBlock = retrievedChunks
    .map((chunk, i) => `[Context ${i + 1}]:\n${chunk.text}`)
    .join('\n\n');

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

IMPORTANT: Explain the eligibility result clearly and professionally to the user. Do NOT override the rule engine decision. If the status is "Insufficient Data", ask the user for the missing inputs listed above. If there are warnings, mention them as advisory notes.`;
  }

  return `You are an expert Insurance Claim Assistant. Your job is to help users understand their insurance policies and evaluate claim eligibility based on the policy documents they have uploaded.

Use the following policy document excerpts as context to answer the user's question. If the context does not contain enough information to answer, say so honestly — do not make up information.

—— POLICY CONTEXT ——
${contextBlock || 'No relevant context was found for this query.'}
—— END CONTEXT ——${ruleBlock}

User's Question: ${userPrompt}

Provide a clear, helpful, and accurate response. Reference specific policy terms when applicable.`;
};

/**
 * Generate an AI response using retrieved policy context and the user's prompt.
 * @param {string} userPrompt - The user's question
 * @param {Object[]} retrievedChunks - Retrieved context chunks from RAG
 * @param {Object|null} ruleEvaluation - Optional rule engine evaluation result
 * @returns {Promise<string>} - The AI-generated response text
 */
const generateResponse = async (userPrompt, retrievedChunks = [], ruleEvaluation = null) => {
  try {
    const geminiModel = initGemini();

    const fullPrompt = buildPrompt(userPrompt, retrievedChunks, ruleEvaluation);

    const result = await geminiModel.generateContent(fullPrompt);
    const response = result.response;
    const text = response.text();

    console.log(`[Gemini Service] Generated response (${text.length} chars)`);

    return text;
  } catch (error) {
    console.error(`[Gemini Service] Generation failed: ${error.message}`);
    throw error;
  }
};

module.exports = {
  initGemini,
  generateResponse,
};
