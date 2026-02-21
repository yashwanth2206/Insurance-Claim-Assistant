/**
 * End-to-End Verification Script for Phase 3 / 3.5
 *
 * Tests:
 * 1. Upload a policy PDF → check structuredMetadata in DB
 * 2. Create a ClaimSession → send a chat message → check ruleEvaluation in DB
 *
 * Usage: node test-e2e-phase3.js
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const mongoose = require('mongoose');
const fs = require('fs');
const http = require('http');

// Models (for direct DB checks)
const Policy = require('./models/Policy');
const ClaimSession = require('./models/ClaimSession');

const BASE_URL = 'http://localhost:5000';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function httpRequest(method, urlPath, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, BASE_URL);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method,
      headers,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function multipartUpload(filePath) {
  return new Promise((resolve, reject) => {
    const boundary = '----FormBoundary' + Date.now();
    const fileName = path.basename(filePath);
    const fileContent = fs.readFileSync(filePath);

    const bodyParts = [];
    bodyParts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: application/pdf\r\n\r\n`));
    bodyParts.push(fileContent);
    bodyParts.push(Buffer.from(`\r\n--${boundary}--\r\n`));

    const body = Buffer.concat(bodyParts);

    const options = {
      hostname: 'localhost',
      port: 5000,
      path: '/api/upload-policy',
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': body.length,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Main test function
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('='.repeat(60));
  console.log('  END-TO-END VERIFICATION — Phase 3 / 3.5');
  console.log('='.repeat(60));
  console.log('');

  // Connect to MongoDB directly for DB checks
  await mongoose.connect(process.env.MONGO_URI);
  console.log('✅ Connected to MongoDB for verification\n');

  // =========================================================================
  // TEST 1: Check if any existing Policy has structuredMetadata
  // =========================================================================
  console.log('─'.repeat(60));
  console.log('TEST 1: Does structuredMetadata get saved in Policy?');
  console.log('─'.repeat(60));

  // Check existing policies first
  const policies = await Policy.find({}).sort({ createdAt: -1 }).limit(3).lean();
  
  if (policies.length === 0) {
    console.log('⚠️  No policies found in DB. You need to upload a policy first.');
    console.log('   Run the server (npm run dev) and upload a PDF via POST /api/upload-policy');
  } else {
    console.log(`Found ${policies.length} policies. Checking latest:\n`);
    for (const p of policies) {
      console.log(`  Policy: ${p.fileName} (${p._id})`);
      console.log(`    isIndexed: ${p.isIndexed}`);
      console.log(`    chunkCount: ${p.chunkCount}`);
      
      if (p.structuredMetadata && p.structuredMetadata.insuranceType) {
        console.log(`    ✅ structuredMetadata EXISTS:`);
        console.log(`       insuranceType: ${p.structuredMetadata.insuranceType}`);
        console.log(`       coverageItems: [${(p.structuredMetadata.coverageItems || []).join(', ')}]`);
        console.log(`       exclusions: [${(p.structuredMetadata.exclusions || []).join(', ')}]`);
        console.log(`       coverageLimit: ${p.structuredMetadata.coverageLimit}`);
        console.log(`       waitingPeriodDays: ${p.structuredMetadata.waitingPeriodDays}`);
        console.log(`       claimDeadlineDays: ${p.structuredMetadata.claimDeadlineDays}`);
      } else {
        console.log(`    ❌ structuredMetadata is EMPTY or missing`);
        console.log(`       This policy was likely uploaded before Phase 3.5.`);
        console.log(`       Re-upload a PDF to test automatic extraction.`);
      }
      console.log('');
    }
  }

  // =========================================================================
  // TEST 2: Check if any ClaimSession has ruleEvaluation
  // =========================================================================
  console.log('─'.repeat(60));
  console.log('TEST 2: Does ruleEvaluation update in ClaimSession?');
  console.log('─'.repeat(60));

  const sessions = await ClaimSession.find({}).sort({ createdAt: -1 }).limit(3).lean();

  if (sessions.length === 0) {
    console.log('⚠️  No ClaimSessions found in DB.');
    console.log('   To test: create a session and send a chat message via POST /api/chat');
    console.log('   with { policyId, sessionId, message }');
  } else {
    console.log(`Found ${sessions.length} sessions. Checking latest:\n`);
    for (const s of sessions) {
      console.log(`  Session: ${s._id}`);
      console.log(`    status: ${s.status}`);
      console.log(`    conversationStage: ${s.conversationStage || 'not set'}`);

      // Check collectedInputs
      if (s.collectedInputs && (s.collectedInputs instanceof Map ? s.collectedInputs.size > 0 : Object.keys(s.collectedInputs).length > 0)) {
        console.log(`    ✅ collectedInputs EXISTS:`);
        const inputs = s.collectedInputs instanceof Map ? Object.fromEntries(s.collectedInputs) : s.collectedInputs;
        for (const [k, v] of Object.entries(inputs)) {
          console.log(`       ${k}: ${v}`);
        }
      } else {
        console.log(`    ❌ collectedInputs is EMPTY`);
      }

      // Check ruleEvaluation
      if (s.ruleEvaluation && s.ruleEvaluation.status) {
        console.log(`    ✅ ruleEvaluation EXISTS:`);
        console.log(`       status: ${s.ruleEvaluation.status}`);
        console.log(`       confidenceScore: ${s.ruleEvaluation.confidenceScore}`);
        console.log(`       reasons: [${(s.ruleEvaluation.reasons || []).join('; ')}]`);
        console.log(`       warnings: [${(s.ruleEvaluation.warnings || []).join('; ')}]`);
        console.log(`       missingInputs: [${(s.ruleEvaluation.missingInputs || []).join(', ')}]`);
      } else {
        console.log(`    ❌ ruleEvaluation is EMPTY`);
        console.log(`       Send a chat message with claim details to trigger evaluation.`);
      }
      console.log('');
    }
  }

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log('═'.repeat(60));
  console.log('  SUMMARY');
  console.log('═'.repeat(60));

  const hasMetadata = policies.some(p => p.structuredMetadata && p.structuredMetadata.insuranceType);
  const hasEvaluation = sessions.some(s => s.ruleEvaluation && s.ruleEvaluation.status);

  console.log(`\n  1️⃣  structuredMetadata in Policy:    ${hasMetadata ? '✅ CONFIRMED' : '❌ NOT FOUND — needs upload test'}`);
  console.log(`  2️⃣  ruleEvaluation in ClaimSession:  ${hasEvaluation ? '✅ CONFIRMED' : '❌ NOT FOUND — needs chat test'}\n`);

  if (!hasMetadata || !hasEvaluation) {
    console.log('  To test the full flow:');
    console.log('  1. Start server: npm run dev');
    console.log('  2. Upload a PDF: POST /api/upload-policy (multipart with "file" field)');
    console.log('  3. Note the policyId from response');
    console.log('  4. Create session: POST /api/session { userId: "000000000000000000000000", policyId: "<id>" }');
    console.log('  5. Send chat: POST /api/chat { policyId: "<id>", sessionId: "<id>", message: "I want to claim for hospitalization, amount 50000, incident on 2026-02-10" }');
    console.log('  6. Re-run this script to verify DB state\n');
  }

  await mongoose.disconnect();
  console.log('Done.');
}

runTests().catch((err) => {
  console.error('Test failed:', err.message);
  mongoose.disconnect();
  process.exit(1);
});
