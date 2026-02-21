/**
 * Document Processor Service
 *
 * Handles:
 * - PDF text extraction using pdf-parse
 * - Text cleaning and normalization
 * - Word-based document chunking (500–800 words with overlap)
 */

const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');

/**
 * Extract text content from an uploaded PDF document.
 * @param {string} filePath - Absolute path to the uploaded PDF file
 * @returns {Promise<string>} - Extracted and cleaned text content
 */
const extractText = async (filePath) => {
  try {
    const absolutePath = path.resolve(filePath);

    if (!fs.existsSync(absolutePath)) {
      throw new Error(`File not found: ${absolutePath}`);
    }

    const dataBuffer = fs.readFileSync(absolutePath);
    const pdfData = await pdfParse(dataBuffer);

    if (!pdfData.text || pdfData.text.trim().length === 0) {
      throw new Error('No text content could be extracted from the PDF');
    }

    const cleanedText = cleanText(pdfData.text);

    console.log(`[Document Processor] Extracted ${cleanedText.length} characters from ${path.basename(filePath)}`);

    return cleanedText;
  } catch (error) {
    console.error(`[Document Processor] Text extraction failed: ${error.message}`);
    throw error;
  }
};

/**
 * Clean and normalize extracted text.
 * @param {string} rawText - Raw text from PDF extraction
 * @returns {string} - Cleaned text
 */
const cleanText = (rawText) => {
  return rawText
    // Normalize line endings
    .replace(/\r\n/g, '\n')
    // Replace multiple newlines with double newline (preserve paragraphs)
    .replace(/\n{3,}/g, '\n\n')
    // Replace multiple spaces/tabs with single space
    .replace(/[ \t]+/g, ' ')
    // Remove leading/trailing whitespace from each line
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    // Remove page number artifacts (e.g. "Page 1 of 10", "- 3 -")
    .replace(/(?:Page\s+\d+\s+of\s+\d+|[-–]\s*\d+\s*[-–])/gi, '')
    // Final trim
    .trim();
};

/**
 * Split document text into overlapping chunks by word count.
 * @param {string} content - The full cleaned text content
 * @param {Object} options - Chunking configuration
 * @param {number} options.chunkSize - Target words per chunk (default: 600)
 * @param {number} options.overlap - Overlap words between chunks (default: 50)
 * @returns {string[]} - Array of text chunks
 */
const chunkDocument = (content, options = {}) => {
  const { chunkSize = 600, overlap = 50 } = options;

  if (!content || content.trim().length === 0) {
    return [];
  }

  const words = content.split(/\s+/).filter((w) => w.length > 0);

  // If total words fit in a single chunk, return as-is
  if (words.length <= chunkSize) {
    return [words.join(' ')];
  }

  const chunks = [];
  let start = 0;

  while (start < words.length) {
    const end = Math.min(start + chunkSize, words.length);
    const chunk = words.slice(start, end).join(' ');

    if (chunk.trim().length > 0) {
      chunks.push(chunk.trim());
    }

    // Move forward by (chunkSize - overlap) to create overlapping windows
    start += chunkSize - overlap;

    // Safety: prevent infinite loop if overlap >= chunkSize
    if (chunkSize - overlap <= 0) break;
  }

  console.log(`[Document Processor] Created ${chunks.length} chunks (avg ~${chunkSize} words, ${overlap}-word overlap)`);

  return chunks;
};

/**
 * Extract metadata hints from policy document text.
 * @param {string} content - The document text content
 * @returns {Object} - Extracted metadata
 */
const extractMetadata = (content) => {
  const metadata = {
    policyNumber: '',
    provider: '',
    coverageType: '',
  };

  // Try to find policy number patterns (e.g., "Policy No: ABC12345", "Policy #12345")
  const policyMatch = content.match(/(?:policy\s*(?:no|number|#)[:\s]*)([\w-]+)/i);
  if (policyMatch) metadata.policyNumber = policyMatch[1].trim();

  // Try to find provider/insurer name
  const providerMatch = content.match(/(?:insurer|provider|company|underwritten by)[:\s]*([A-Z][\w\s&]+)/i);
  if (providerMatch) metadata.provider = providerMatch[1].trim().substring(0, 100);

  // Try to find coverage type
  const coverageMatch = content.match(/(?:coverage type|plan type|policy type)[:\s]*([\w\s]+)/i);
  if (coverageMatch) metadata.coverageType = coverageMatch[1].trim().substring(0, 100);

  return metadata;
};

module.exports = {
  extractText,
  cleanText,
  chunkDocument,
  extractMetadata,
};
