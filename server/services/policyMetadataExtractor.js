/**
 * Policy Metadata Extractor Service
 *
 * Automatically extracts structured metadata from indexed policy documents
 * using RAG retrieval + Gemini LLM with a strict JSON extraction prompt.
 *
 * Flow:
 * 1. Retrieve top policy chunks for coverage, exclusions, limits, deadlines
 * 2. Send combined text to Gemini with deterministic JSON-only prompt
 * 3. Parse and validate JSON response
 * 4. Return sanitized metadata object
 */

const { retrieveRelevantChunks } = require('./ragService');
const { extractMetadataJson } = require('./cohereService');

// ---------------------------------------------------------------------------
// Allowed insurance types
// ---------------------------------------------------------------------------
const ALLOWED_TYPES = ['health', 'mobile', 'life', 'vehicle', 'other'];

// ---------------------------------------------------------------------------
// Default metadata fallback
// ---------------------------------------------------------------------------
const DEFAULT_METADATA = {
  insuranceType: 'other',
  coverageItems: [],
  exclusions: [],
  coverageLimit: 0,
  waitingPeriodDays: 0,
  claimDeadlineDays: 30,
};


// ---------------------------------------------------------------------------
// Validation layer — never trust raw LLM output
// ---------------------------------------------------------------------------

/**
 * Validate and sanitize extracted metadata.
 * Protects against bad JSON, hallucination, and missing fields.
 * @param {Object} data - Raw parsed JSON from Gemini
 * @returns {Object} - Sanitized metadata matching Policy.structuredMetadata schema
 */
const validateMetadata = (data) => {
  if (!data || typeof data !== 'object') {
    return { ...DEFAULT_METADATA };
  }

  return {
    insuranceType: ALLOWED_TYPES.includes(data.insuranceType)
      ? data.insuranceType
      : 'other',
    coverageItems: Array.isArray(data.coverageItems)
      ? data.coverageItems.filter((item) => typeof item === 'string' && item.trim().length > 0)
      : [],
    exclusions: Array.isArray(data.exclusions)
      ? data.exclusions.filter((item) => typeof item === 'string' && item.trim().length > 0)
      : [],
    coverageLimit: Number.isFinite(Number(data.coverageLimit))
      ? Math.max(0, Math.floor(Number(data.coverageLimit)))
      : 0,
    waitingPeriodDays: Number.isFinite(Number(data.waitingPeriodDays))
      ? Math.max(0, Math.floor(Number(data.waitingPeriodDays)))
      : 0,
    claimDeadlineDays: Number.isFinite(Number(data.claimDeadlineDays))
      ? Math.max(1, Math.floor(Number(data.claimDeadlineDays)))
      : 30,
  };
};

// ---------------------------------------------------------------------------
// Retrieve policy sections relevant to metadata extraction
// ---------------------------------------------------------------------------

/**
 * Retrieve top policy chunks for metadata-relevant topics.
 * Queries Pinecone for: coverage, exclusions, limits, waiting periods, deadlines.
 * @param {string} policyId - MongoDB policy document ID
 * @returns {Promise<string>} - Combined text block from all relevant chunks
 */
const retrievePolicySections = async (policyId) => {
  const queries = [
    'coverage section covered benefits',
    'exclusions not covered',
    'coverage limit maximum amount sum insured',
    'waiting period',
    'claim deadline filing period',
  ];

  const allChunks = [];
  const seenTexts = new Set();

  for (const query of queries) {
    try {
      const chunks = await retrieveRelevantChunks(policyId, query, 2);
      for (const chunk of chunks) {
        // Deduplicate by text content
        if (chunk.text && !seenTexts.has(chunk.text)) {
          seenTexts.add(chunk.text);
          allChunks.push(chunk.text);
        }
      }
    } catch (error) {
      console.error(`[Metadata Extractor] Retrieval failed for query "${query}": ${error.message}`);
    }
  }

  console.log(`[Metadata Extractor] Retrieved ${allChunks.length} unique chunks for extraction`);
  return allChunks.join('\n\n---\n\n');
};

// ---------------------------------------------------------------------------
// Main extraction function
// ---------------------------------------------------------------------------

/**
 * Extract structured metadata from an indexed policy using RAG + Gemini.
 * @param {string} policyId - MongoDB policy document ID (must be indexed in Pinecone already)
 * @returns {Promise<Object>} - Validated structuredMetadata object
 */
const extractStructuredMetadata = async (policyId) => {
  try {
    console.log(`[Metadata Extractor] Starting extraction for policy ${policyId}...`);

    // 1. Retrieve relevant policy sections
    const policyText = await retrievePolicySections(policyId);

    if (!policyText || policyText.trim().length < 50) {
      console.warn('[Metadata Extractor] Insufficient policy text retrieved. Using defaults.');
      return { ...DEFAULT_METADATA };
    }

    // 2. Send to OpenRouter (Llama 3.3 70B) with JSON extraction prompt
    let rawText = await extractMetadataJson(policyText);
    rawText = rawText.trim();

    console.log(`[Metadata Extractor] LLM returned ${rawText.length} chars`);

    // 3. Parse JSON safely — strip markdown fences if present
    rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (parseError) {
      console.error(`[Metadata Extractor] JSON parse failed: ${parseError.message}`);
      console.error(`[Metadata Extractor] Raw output: ${rawText.substring(0, 300)}`);
      return { ...DEFAULT_METADATA };
    }

    // 4. Validate and sanitize
    const validated = validateMetadata(parsed);

    console.log(`[Metadata Extractor] Extracted: type=${validated.insuranceType}, ${validated.coverageItems.length} coverage items, ${validated.exclusions.length} exclusions, limit=${validated.coverageLimit}`);

    return validated;
  } catch (error) {
    console.error(`[Metadata Extractor] Extraction failed: ${error.message}`);
    return { ...DEFAULT_METADATA };
  }
};

module.exports = {
  extractStructuredMetadata,
  retrievePolicySections,
  validateMetadata,
  DEFAULT_METADATA,
};
