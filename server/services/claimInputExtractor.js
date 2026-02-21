/**
 * Claim Input Extractor Service
 *
 * Extracts structured claim fields from a user's chat message
 * using keyword/pattern matching.
 *
 * This is a placeholder implementation. In a future phase,
 * this can be upgraded to use Gemini-based extraction.
 *
 * Returns: { claimType, claimAmount, incidentDate, diagnosis,
 *            deviceModel, beneficiary, vehicleNumber }
 */

/**
 * Extract structured claim data from a user message.
 * @param {string} message - The user's raw chat message
 * @returns {Object} - Extracted key-value pairs (only non-empty fields)
 */
const extractClaimInputs = (message) => {
  if (!message || message.trim().length === 0) {
    return {};
  }

  const inputs = {};
  const text = message.toLowerCase();

  // ---------------------------------------------------------------
  // Claim Type detection
  // ---------------------------------------------------------------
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

  // ---------------------------------------------------------------
  // Claim Amount detection
  // ---------------------------------------------------------------
  // Matches: "50000", "₹50,000", "Rs. 1,00,000", "amount 50000", "INR 25000"
  const amountMatch = message.match(
    /(?:amount|claim|cost|bill|expense|rs\.?|inr|₹)\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)/i
  ) || message.match(
    /([\d,]+(?:\.\d{1,2})?)\s*(?:rupees|rs|inr|₹)/i
  ) || message.match(
    /\b(\d{4,})\b/  // Fallback: any number with 4+ digits likely an amount
  );

  if (amountMatch) {
    const cleaned = amountMatch[1].replace(/,/g, '');
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 0) {
      inputs.claimAmount = num.toString();
    }
  }

  // ---------------------------------------------------------------
  // Incident Date detection
  // ---------------------------------------------------------------
  // Matches: "2026-02-10", "10/02/2026", "Feb 10, 2026", "10 Feb 2026"
  const datePatterns = [
    /(\d{4}-\d{2}-\d{2})/,                           // ISO: 2026-02-10
    /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/,           // DD/MM/YYYY or MM/DD/YYYY
    /(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*,?\s*\d{2,4})/i, // 10 Feb 2026
    /(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s*\d{2,4})/i,  // Feb 10, 2026
  ];

  for (const pattern of datePatterns) {
    const match = message.match(pattern);
    if (match) {
      const parsed = new Date(match[0]);
      if (!isNaN(parsed.getTime())) {
        inputs.incidentDate = parsed.toISOString().split('T')[0];
        break;
      }
      // Try DD/MM/YYYY interpretation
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

  // ---------------------------------------------------------------
  // Diagnosis / Medical condition detection
  // ---------------------------------------------------------------
  const diagnosisMatch = message.match(
    /(?:diagnosis|diagnosed|condition|illness|disease|ailment|treatment for|suffering from)[:\s]+([a-zA-Z\s]+?)(?:\.|,|$)/i
  );
  if (diagnosisMatch) {
    inputs.diagnosis = diagnosisMatch[1].trim().substring(0, 100);
  }

  // ---------------------------------------------------------------
  // Device Model detection (for mobile)
  // ---------------------------------------------------------------
  const deviceMatch = message.match(
    /(?:device|phone|model|handset|mobile)[:\s]+([a-zA-Z0-9\s]+?)(?:\.|,|$)/i
  );
  if (deviceMatch) {
    inputs.deviceModel = deviceMatch[1].trim().substring(0, 50);
  }

  // ---------------------------------------------------------------
  // Vehicle Number detection
  // ---------------------------------------------------------------
  const vehicleMatch = message.match(
    /(?:vehicle|car|bike|registration|reg)\s*(?:no|number|#)?[:\s]*([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{1,4})/i
  );
  if (vehicleMatch) {
    inputs.vehicleNumber = vehicleMatch[1].trim().toUpperCase();
  }

  // ---------------------------------------------------------------
  // Beneficiary detection (for life insurance)
  // ---------------------------------------------------------------
  const beneficiaryMatch = message.match(
    /(?:beneficiary|nominee|next of kin)[:\s]+([a-zA-Z\s]+?)(?:\.|,|$)/i
  );
  if (beneficiaryMatch) {
    inputs.beneficiary = beneficiaryMatch[1].trim().substring(0, 100);
  }

  return inputs;
};

module.exports = {
  extractClaimInputs,
};
