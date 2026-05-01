/**
 * Upload Policy Controller
 * Handles policy document upload with full RAG pipeline:
 * Extract text → Chunk → Index in Pinecone → Save to MongoDB
 */

const path = require('path');
const Policy = require('../models/Policy');
const ClaimSession = require('../models/ClaimSession');
const { extractText, chunkDocument, extractMetadata } = require('../services/documentProcessor');
const { indexPolicyChunks } = require('../services/ragService');
const { extractStructuredMetadata } = require('../services/policyMetadataExtractor');

// @desc    Upload a policy document, extract text, chunk, and index in Pinecone
// @route   POST /api/upload-policy
// @access  Public (will be protected in future)
const uploadPolicy = async (req, res, next) => {
  try {
    // 1. Validate file upload
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded. Please attach a document (PDF or Image).',
      });
    }

    const { filename, path: filePath, mimetype, size, originalname } = req.file;

    // Validate userId
    const userId = req.body.userId;
    console.log(`[Upload] Processing file: ${filename} for userId: ${userId}`);

    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId is required' });
    }

    // Validate mimetype (already filtered by multer but good to check)
    if (!mimetype.includes('pdf') && !mimetype.includes('image')) {
      console.warn(`[Upload] Non-standard mimetype: ${mimetype}`);
    }

    // 2. Extract text from PDF
    let text;
    try {
      text = await extractText(filePath);
    } catch (extractError) {
      return res.status(422).json({
        success: false,
        message: `Failed to extract text from document: ${extractError.message}`,
      });
    }

    if (!text || text.trim().length === 0) {
      console.warn('[Upload] Extracted text is empty or very short.');
      text = text || ''; // Ensure it's not null
    }

    // 3. Chunk the document
    const chunks = chunkDocument(text, { chunkSize: 600, overlap: 50 });

    if (chunks.length === 0) {
      return res.status(422).json({
        success: false,
        message: 'Failed to create text chunks from the document.',
      });
    }

    // 4. Extract metadata hints
    const metadata = extractMetadata(text);

    // 5. Determine file type
    const ext = path.extname(filename).replace('.', '').toLowerCase();
    const fileType = ['pdf', 'docx', 'txt', 'png', 'jpg'].includes(ext) ? ext : 'pdf';

    // 6. Save policy to MongoDB (initially not indexed)
    const policy = await Policy.create({
      userId,
      fileName: filename,
      documentName: req.body.documentName || originalname,
      extractedText: text,
      fileUrl: `/uploads/${filename}`,
      fileType,
      metadata,
      isIndexed: false,
      chunkCount: 0,
    });

    console.log(`[Upload] Policy saved to MongoDB: ${policy._id}`);

    // 6b. Find existing session or create a new one
    let session;
    const existingSessionId = req.body.sessionId;
    if (existingSessionId) {
      session = await ClaimSession.findById(existingSessionId);
      if (session) {
        console.log(`[Upload] Adding document to existing session ${session._id}`);
        // Add to policyIds array
        if (!session.policyIds) session.policyIds = [];
        if (!session.policyIds.includes(policy._id)) {
          session.policyIds.push(policy._id);
        }
        // Also update primary policyId if none set (unlikely but safe)
        if (!session.policyId) session.policyId = policy._id;
        await session.save();
      }
    }
    if (!session) {
      session = await ClaimSession.create({
        userId,
        policyId: policy._id,
        policyIds: [policy._id],
      });
      console.log(`[Upload] New session created: ${session._id}`);
    }

    // 7. Index chunks in Pinecone
    try {
      const indexResult = await indexPolicyChunks(policy._id.toString(), chunks);

      // 8. Update policy with indexing status
      policy.isIndexed = true;
      policy.chunkCount = indexResult.chunksIndexed;
      await policy.save();

      console.log(`[Upload] Policy ${policy._id} fully indexed (${indexResult.chunksIndexed} chunks)`);

      // 8b. Extract structured metadata via Cohere
      try {
        console.log(`[Upload] Extracting structured metadata for policy ${policy._id}...`);
        const structuredMeta = await extractStructuredMetadata(policy._id.toString());
        policy.structuredMetadata = structuredMeta;
        await policy.save();
        console.log(`[Upload] Structured metadata extracted: type=${structuredMeta.insuranceType}`);
      } catch (metaError) {
        console.error(`[Upload] Metadata extraction failed: ${metaError.message}`);
        // Non-critical — policy is still usable without structured metadata
      }
    } catch (indexError) {
      console.error(`[Upload] Pinecone indexing failed: ${indexError.message}`);
      // Policy is saved but not indexed — can retry later
      return res.status(207).json({
        success: true,
        message: 'Policy uploaded and saved, but vector indexing failed. You can retry indexing later.',
        data: {
          policyId: policy._id,
          sessionId: session._id,
          fileName: filename,
          chunkCount: chunks.length,
          isIndexed: false,
          indexError: indexError.message,
        },
      });
    }

    // 9. Success response
    res.status(201).json({
      success: true,
      message: 'Policy uploaded, processed, and indexed successfully.',
      data: {
        policyId: policy._id,
        sessionId: session._id,
        fileName: filename,
        fileType,
        chunkCount: policy.chunkCount,
        isIndexed: policy.isIndexed,
        metadata,
        structuredMetadata: policy.structuredMetadata || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Re-extract structured metadata for an existing indexed policy
// @route   POST /api/upload-policy/re-extract/:policyId
// @access  Public (will be protected in future)
const reExtractMetadata = async (req, res, next) => {
  try {
    const { policyId } = req.params;

    const policy = await Policy.findById(policyId);
    if (!policy) {
      return res.status(404).json({ success: false, message: 'Policy not found.' });
    }
    if (!policy.isIndexed) {
      return res.status(400).json({ success: false, message: 'Policy is not indexed yet. Please re-upload.' });
    }

    console.log(`[Upload] Re-extracting metadata for policy ${policyId}...`);

    const structuredMeta = await extractStructuredMetadata(policyId);
    policy.structuredMetadata = structuredMeta;
    await policy.save();

    console.log(`[Upload] Metadata re-extracted: type=${structuredMeta.insuranceType}, ${structuredMeta.coverageItems.length} coverage items`);

    res.status(200).json({
      success: true,
      message: 'Metadata re-extracted successfully.',
      data: { policyId, structuredMetadata: structuredMeta },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  uploadPolicy,
  reExtractMetadata,
};
