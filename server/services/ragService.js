/**
 * RAG Service — Retrieval-Augmented Generation
 *
 * Handles:
 * - Pinecone vector database initialization and management
 * - Text embedding via HuggingFace sentence-transformers (MiniLM, dim=384)
 * - Policy chunk indexing (upsert to Pinecone)
 * - Semantic retrieval of relevant chunks for a query
 */

const { Pinecone } = require('@pinecone-database/pinecone');

// -------------------------
// Singleton state
// -------------------------
let pineconeClient = null;
let pineconeIndex = null;
let embeddingPipeline = null;

/**
 * Lazily load the @xenova/transformers embedding pipeline.
 * Uses all-MiniLM-L6-v2 which produces 384-dim embeddings.
 * @returns {Promise<Function>} - The pipeline function
 */
const getEmbeddingPipeline = async () => {
  if (embeddingPipeline) return embeddingPipeline;

  // Dynamic import because @xenova/transformers is ESM
  const { pipeline } = await import('@xenova/transformers');
  embeddingPipeline = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');

  console.log('[RAG Service] Embedding model loaded: Xenova/all-MiniLM-L6-v2');
  return embeddingPipeline;
};

/**
 * Initialize Pinecone client and ensure the index exists.
 * Creates the index if it doesn't exist (384 dimensions, cosine metric).
 */
const initPinecone = async () => {
  if (pineconeIndex) return pineconeIndex;

  const apiKey = process.env.PINECONE_API_KEY;
  const indexName = process.env.PINECONE_INDEX_NAME || 'insurance-policies';

  if (!apiKey || apiKey === 'your_pinecone_api_key') {
    throw new Error('PINECONE_API_KEY is not configured. Please set it in .env');
  }

  pineconeClient = new Pinecone({ apiKey });

  // Check if index exists, create if not
  const existingIndexes = await pineconeClient.listIndexes();
  const indexNames = existingIndexes.indexes?.map((idx) => idx.name) || [];

  if (!indexNames.includes(indexName)) {
    console.log(`[RAG Service] Creating Pinecone index "${indexName}"...`);
    await pineconeClient.createIndex({
      name: indexName,
      dimension: 384,
      metric: 'cosine',
      spec: {
        serverless: {
          cloud: 'aws',
          region: 'us-east-1',
        },
      },
    });

    // Wait for index to be ready
    console.log('[RAG Service] Waiting for index to be ready...');
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }

  pineconeIndex = pineconeClient.index(indexName);
  console.log(`[RAG Service] Pinecone index "${indexName}" ready`);

  return pineconeIndex;
};

/**
 * Generate a 384-dim embedding vector for a text string.
 * @param {string} text - Text to embed
 * @returns {Promise<number[]>} - 384-dimensional float array
 */
const generateEmbedding = async (text) => {
  const pipe = await getEmbeddingPipeline();

  // Truncate to ~512 tokens to stay within model limits
  const truncated = text.substring(0, 2000);

  const output = await pipe(truncated, { pooling: 'mean', normalize: true });

  // Convert from Tensor to plain array
  return Array.from(output.data);
};

/**
 * Index policy chunks into Pinecone.
 * @param {string} policyId - MongoDB policy document ID
 * @param {string[]} chunks - Array of text chunks to index
 * @returns {Promise<Object>} - Indexing result with count
 */
const indexPolicyChunks = async (policyId, chunks) => {
  try {
    const index = await initPinecone();

    console.log(`[RAG Service] Indexing ${chunks.length} chunks for policy ${policyId}...`);

    // Generate embeddings and build vectors in batches
    const BATCH_SIZE = 10;
    let totalUpserted = 0;

    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);
      const vectors = [];

      for (let j = 0; j < batch.length; j++) {
        const chunkIndex = i + j;
        const embedding = await generateEmbedding(batch[j]);

        vectors.push({
          id: `${policyId}_chunk_${chunkIndex}`,
          values: embedding,
          metadata: {
            policyId: policyId.toString(),
            chunkIndex,
            text: batch[j].substring(0, 1000), // Pinecone metadata limit
          },
        });
      }

      // Pinecone v7: upsert expects { records: [...] } not a bare array
      await index.upsert({ records: vectors });
      totalUpserted += vectors.length;
      console.log(`[RAG Service] Upserted batch ${Math.floor(i / BATCH_SIZE) + 1}: ${totalUpserted}/${chunks.length} chunks`);
    }

    console.log(`[RAG Service] Successfully indexed ${totalUpserted} chunks for policy ${policyId}`);

    return {
      success: true,
      chunksIndexed: totalUpserted,
    };
  } catch (error) {
    console.error(`[RAG Service] Indexing failed: ${error.message}`);
    throw error;
  }
};

/**
 * Retrieve the most relevant chunks for a query, scoped to a specific policy.
 * @param {string} policyId - Policy ID to filter by
 * @param {string} query - User's question or search query
 * @param {number} topK - Number of top results to return (default: 3)
 * @returns {Promise<Object[]>} - Array of { text, score, chunkIndex }
 */
const retrieveRelevantChunks = async (policyId, query, topK = 3) => {
  try {
    const index = await initPinecone();

    const queryEmbedding = await generateEmbedding(query);

    const policyIdArray = Array.isArray(policyId)
      ? policyId.map((id) => id.toString())
      : [policyId.toString()];

    const results = await index.query({
      topK,
      vector: queryEmbedding,
      includeMetadata: true,
      filter: {
        policyId: { $in: policyIdArray },
      },
    });

    const chunks = (results.matches || []).map((match) => ({
      text: match.metadata?.text || '',
      score: match.score,
      chunkIndex: match.metadata?.chunkIndex,
    }));

    console.log(`[RAG Service] Retrieved ${chunks.length} chunks for query (policy: ${policyId})`);

    return chunks;
  } catch (error) {
    console.error(`[RAG Service] Retrieval failed: ${error.message}`);
    throw error;
  }
};

module.exports = {
  initPinecone,
  generateEmbedding,
  indexPolicyChunks,
  retrieveRelevantChunks,
};
