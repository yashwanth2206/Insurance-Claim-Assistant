/**
 * Full E2E Test — Phase 3/3.5
 * Creates a test PDF, starts the server, uploads the PDF, creates a session,
 * sends a chat message, and verifies the DB state.
 *
 * Usage: node test-live-flow.js
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const mongoose = require('mongoose');
const http = require('http');
const fs = require('fs');

const Policy = require('./models/Policy');
const ClaimSession = require('./models/ClaimSession');

// ---------------------------------------------------------------------------
// Create a minimal test PDF
// This is the minimal valid PDF structure
// ---------------------------------------------------------------------------
function createTestPdf(filePath) {
  // Minimal PDF with health insurance policy text
  const policyText = `
    HEALTH INSURANCE POLICY DOCUMENT
    Policy Number: HLT-2026-001
    Provider: National Health Insurance Co.
    Policy Type: Health Insurance

    COVERAGE SECTION
    This policy covers the following:
    - Hospitalization expenses up to coverage limit
    - Surgery and operation costs
    - ICU charges
    - Pre and post hospitalization expenses (30 days before, 60 days after)
    - Day care procedures
    - Ambulance charges up to Rs 2000

    COVERAGE LIMIT
    Maximum Sum Insured: Rs 500000 (Five Lakhs)
    Per claim maximum: Rs 500000

    EXCLUSIONS
    The following are NOT covered under this policy:
    - Cosmetic surgery or aesthetic treatments
    - Dental treatment unless due to accident
    - Self-inflicted injuries
    - Pre-existing conditions (first 2 years)
    - Substance abuse related treatment
    - Experimental treatments

    WAITING PERIOD
    Initial waiting period: 30 days from policy start date
    Pre-existing disease waiting period: 24 months
    Specific disease waiting period: 2 years

    CLAIM FILING
    Claim deadline: Claims must be filed within 90 days of discharge
    Required documents: Hospital bills, discharge summary, prescription
    Cashless facility available at network hospitals
  `;

  // Create a minimal PDF with the policy text
  const textStream = Buffer.from(policyText, 'utf-8');
  const streamLength = textStream.length;

  const pdf = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj

2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj

3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792]
   /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj

4 0 obj
<< /Length ${policyText.length} >>
stream
BT
/F1 10 Tf
50 750 Td
${policyText.split('\n').map(line => `(${line.trim()}) Tj T*`).join('\n')}
ET
endstream
endobj

5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj

xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000266 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
%%EOF`;

  fs.writeFileSync(filePath, pdf);
  console.log(`[Test] Created test PDF: ${filePath}`);
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
function postJSON(urlPath, data) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const options = {
      hostname: 'localhost', port: 5000, path: urlPath, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    };
    const req = http.request(options, (res) => {
      let d = '';
      res.on('data', (chunk) => (d += chunk));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(d) }); }
        catch { resolve({ status: res.statusCode, body: d }); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function uploadFile(filePath) {
  return new Promise((resolve, reject) => {
    const boundary = '----TestBoundary' + Date.now();
    const fileName = path.basename(filePath);
    const fileContent = fs.readFileSync(filePath);

    const pre = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="policyDocument"; filename="${fileName}"\r\nContent-Type: application/pdf\r\n\r\n`
    );
    const post = Buffer.from(`\r\n--${boundary}--\r\n`);
    const body = Buffer.concat([pre, fileContent, post]);

    const options = {
      hostname: 'localhost', port: 5000, path: '/api/upload-policy', method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': body.length },
    };

    const req = http.request(options, (res) => {
      let d = '';
      res.on('data', (chunk) => (d += chunk));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(d) }); }
        catch { resolve({ status: res.statusCode, body: d }); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log('='.repeat(60));
  console.log('  LIVE E2E TEST — Phase 3 / 3.5');
  console.log('='.repeat(60));

  // Step 0: Check server is running
  try {
    const health = await postJSON('/api/health', {}).catch(() => null);
    if (!health) throw new Error('Server not reachable');
    console.log('\n[OK] Server is running\n');
  } catch {
    console.error('\n[FAIL] Server is NOT running on port 5000!');
    console.error('  Start it first: cd server && npm run dev\n');
    process.exit(1);
  }

  // Step 1: Create test PDF
  const testPdfPath = path.resolve(__dirname, 'uploads', 'test-health-policy.pdf');
  createTestPdf(testPdfPath);

  // Step 2: Upload the PDF
  console.log('\n[STEP 1] Uploading test policy...');
  const uploadRes = await uploadFile(testPdfPath);
  console.log(`  Response status: ${uploadRes.status}`);
  console.log(`  Success: ${uploadRes.body?.success}`);
  console.log(`  Message: ${uploadRes.body?.message}`);

  const policyId = uploadRes.body?.data?.policyId;
  if (!policyId) {
    console.error('\n[FAIL] Upload did not return a policyId! Response:', JSON.stringify(uploadRes.body, null, 2));
    process.exit(1);
  }
  console.log(`  PolicyId: ${policyId}`);
  console.log(`  structuredMetadata from response:`, JSON.stringify(uploadRes.body?.data?.structuredMetadata, null, 2));

  // Step 3: Verify DB — Policy.structuredMetadata
  console.log('\n[STEP 2] Checking Policy in MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  const policyDoc = await Policy.findById(policyId).lean();

  if (policyDoc.structuredMetadata && policyDoc.structuredMetadata.insuranceType) {
    console.log('  ✅ CONFIRM 1: structuredMetadata EXISTS in DB');
    console.log('    insuranceType:', policyDoc.structuredMetadata.insuranceType);
    console.log('    coverageItems:', JSON.stringify(policyDoc.structuredMetadata.coverageItems));
    console.log('    exclusions:', JSON.stringify(policyDoc.structuredMetadata.exclusions));
    console.log('    coverageLimit:', policyDoc.structuredMetadata.coverageLimit);
    console.log('    waitingPeriodDays:', policyDoc.structuredMetadata.waitingPeriodDays);
    console.log('    claimDeadlineDays:', policyDoc.structuredMetadata.claimDeadlineDays);
  } else {
    console.log('  ❌ CONFIRM 1 FAILED: structuredMetadata is EMPTY');
    console.log('    Raw value:', JSON.stringify(policyDoc.structuredMetadata));
  }

  // Step 4: Create a ClaimSession
  console.log('\n[STEP 3] Creating ClaimSession...');
  const session = await ClaimSession.create({
    userId: new mongoose.Types.ObjectId('000000000000000000000000'),
    policyId: policyId,
    status: 'active',
  });
  const sessionId = session._id.toString();
  console.log(`  SessionId: ${sessionId}`);

  // Step 5: Send a chat message with claim details
  console.log('\n[STEP 4] Sending chat message with claim data...');
  const chatRes = await postJSON('/api/chat', {
    policyId,
    sessionId,
    message: 'I want to claim for hospitalization, amount 50000, incident on 2026-02-10, diagnosed with fracture',
  });
  console.log(`  Chat status: ${chatRes.status}`);
  console.log(`  extractedInputs:`, JSON.stringify(chatRes.body?.data?.extractedInputs));
  console.log(`  ruleEvaluation from response:`, JSON.stringify(chatRes.body?.data?.ruleEvaluation, null, 2));

  // Step 6: Verify DB — ClaimSession.ruleEvaluation
  console.log('\n[STEP 5] Checking ClaimSession in MongoDB...');
  const sessionDoc = await ClaimSession.findById(sessionId).lean();

  if (sessionDoc.ruleEvaluation && sessionDoc.ruleEvaluation.status) {
    console.log('  ✅ CONFIRM 2: ruleEvaluation EXISTS in DB');
    console.log('    status:', sessionDoc.ruleEvaluation.status);
    console.log('    confidenceScore:', sessionDoc.ruleEvaluation.confidenceScore);
    console.log('    reasons:', JSON.stringify(sessionDoc.ruleEvaluation.reasons));
    console.log('    warnings:', JSON.stringify(sessionDoc.ruleEvaluation.warnings));
    console.log('    missingInputs:', JSON.stringify(sessionDoc.ruleEvaluation.missingInputs));
  } else {
    console.log('  ❌ CONFIRM 2 FAILED: ruleEvaluation is EMPTY');
    console.log('    Raw value:', JSON.stringify(sessionDoc.ruleEvaluation));
  }

  if (sessionDoc.collectedInputs) {
    console.log('  collectedInputs:', JSON.stringify(Object.fromEntries(sessionDoc.collectedInputs)));
  }

  console.log('  conversationStage:', sessionDoc.conversationStage);

  // Summary
  console.log('\n' + '='.repeat(60));
  const ok1 = !!(policyDoc.structuredMetadata && policyDoc.structuredMetadata.insuranceType);
  const ok2 = !!(sessionDoc.ruleEvaluation && sessionDoc.ruleEvaluation.status);
  console.log(`  1. structuredMetadata saved in Policy:     ${ok1 ? '✅ CONFIRMED' : '❌ FAILED'}`);
  console.log(`  2. ruleEvaluation updated in ClaimSession: ${ok2 ? '✅ CONFIRMED' : '❌ FAILED'}`);
  console.log('='.repeat(60));

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Test failed:', err);
  mongoose.disconnect().catch(() => {});
  process.exit(1);
});
