# 🛡️ InsuranceClaimPro — Technical Documentation

> **Last updated:** Phase 3.5 (Automatic Metadata Extraction)
> This document covers every phase completed so far. Use it as a reference for the project's architecture, data flow, and implementation details.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Phase 1 — Foundation](#3-phase-1--foundation)
4. [Phase 2 — RAG Pipeline & Gemini](#4-phase-2--rag-pipeline--gemini)
5. [Phase 3 — Rule Engine & Eligibility](#5-phase-3--rule-engine--eligibility)
6. [Phase 3.5 — Automatic Metadata Extraction](#6-phase-35--automatic-metadata-extraction)
7. [Data Models](#7-data-models)
8. [API Reference](#8-api-reference)
9. [Services In-Depth](#9-services-in-depth)
10. [Environment Variables](#10-environment-variables)
11. [Future Roadmap](#11-future-roadmap)

---

## 1. Project Overview

InsuranceClaimPro is a full-stack **MERN** application that uses AI to help users understand their insurance policies, chat with an AI assistant, and evaluate claim eligibility.

**Tech Stack:**
- Frontend: React 19 + Vite + React Router v7
- Backend: Node.js + Express
- Database: MongoDB Atlas (Mongoose ODM)
- Vector DB: Pinecone (serverless, AWS us-east-1)
- Embeddings: HuggingFace all-MiniLM-L6-v2 (384-dim, local)
- LLM: Google Gemini 2.0 Flash
- File Upload: Multer + pdf-parse

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                      FRONTEND (React + Vite)                        │
│  Landing — Upload Policy — AI Chat — Dashboard                      │
└────────────────────────────┬────────────────────────────────────────┘
                             │ REST API
┌────────────────────────────▼────────────────────────────────────────┐
│                    BACKEND (Node.js + Express)                      │
│                                                                     │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────────────┐  │
│  │ Upload Ctrl     │  │ Chat Ctrl      │  │ Session/Elig Ctrl    │  │
│  └───────┬────────┘  └───────┬────────┘  └──────────┬───────────┘  │
│          │                   │                       │              │
│  ┌───────▼────────┐  ┌──────▼─────────┐  ┌─────────▼───────────┐  │
│  │ docProcessor   │  │ ragService     │  │ ruleEngineService   │  │
│  │ (pdf-parse)    │  │ (Pinecone +    │  │ (multi-insurance    │  │
│  │                │  │  MiniLM)       │  │  evaluators)        │  │
│  └────────────────┘  └────────────────┘  └─────────────────────┘  │
│                              │                       │              │
│                       ┌──────▼───────┐  ┌───────────▼───────────┐  │
│                       │ geminiService│  │ claimInputExtractor   │  │
│                       │ (Gemini 2.0) │  │ (regex extraction)    │  │
│                       └──────────────┘  └───────────────────────┘  │
└────────────────────────────┬────────────────────────────────────────┘
                             │
           ┌─────────────────┼─────────────────┐
           ▼                 ▼                 ▼
    ┌────────────┐    ┌────────────┐    ┌────────────┐
    │  MongoDB   │    │  Pinecone  │    │  Gemini    │
    │  Atlas     │    │  (Vector)  │    │  API       │
    └────────────┘    └────────────┘    └────────────┘
```

---

## 3. Phase 1 — Foundation

**Status: ✅ Complete**

What was built:
- Express server (`server.js`) with Helmet, CORS, Morgan, error handler
- MongoDB Atlas connection (`config/db.js`)
- 5 Mongoose models: `User`, `Policy`, `ClaimSession`, `ChatMessage`, `EligibilityResult`
- 4 route files: upload, chat, session, eligibility
- React frontend with Vite: Navbar, Footer, Sidebar, 4 pages (Landing, Upload, Chat, Dashboard)
- Global CSS design system
- Client-side routing

---

## 4. Phase 2 — RAG Pipeline & Gemini

**Status: ✅ Complete**

What was built:

### Document Processing Pipeline
`server/services/documentProcessor.js`
1. **Extract** — `pdf-parse` extracts raw text from uploaded PDFs
2. **Clean** — Normalize whitespace, remove page artifacts, trim
3. **Chunk** — Word-based chunking (600 words, 50-word overlap)
4. **Metadata** — Regex extraction of policy number, provider, coverage type

### RAG Service
`server/services/ragService.js`
1. **Embed** — `@xenova/transformers` loads `all-MiniLM-L6-v2` locally (384-dim vectors)
2. **Index** — Batch upsert to Pinecone with `policyId` metadata filter
3. **Retrieve** — Semantic search: embed user query → Pinecone top-3 → return chunks

### Gemini Service
`server/services/geminiService.js`
- Initializes `gemini-2.0-flash` model
- Builds context-aware prompts from retrieved chunks
- Generates AI responses

### Upload Controller
`server/controllers/uploadController.js`
- Full pipeline: Upload PDF → Extract → Chunk → Index in Pinecone → Extract Structured Metadata → Save to MongoDB

### Chat Controller (Phase 2 version)
- Query → RAG Retrieve → Gemini Generate → Save messages

---

## 5. Phase 3 — Rule Engine & Eligibility

**Status: ✅ Complete**

### 5.1 Model Upgrades

#### Policy.structuredMetadata (NEW)
```js
structuredMetadata: {
  insuranceType: String,       // 'health' | 'mobile' | 'life' | 'vehicle'
  coverageItems: [String],     // e.g. ['hospitalization', 'surgery', 'consultation']
  exclusions: [String],        // e.g. ['cosmetic surgery', 'pre-existing conditions']
  coverageLimit: Number,       // e.g. 500000 (in INR)
  waitingPeriodDays: Number,   // e.g. 30
  claimDeadlineDays: Number    // e.g. 90
}
```

#### ClaimSession — New Fields
```js
collectedInputs: Map<String, String>  // accumulated from chat messages
ruleEvaluation: {
  status: 'Eligible' | 'Not Eligible' | 'Needs Review' | 'Insufficient Data',
  reasons: [String],
  warnings: [String],
  missingInputs: [String],
  confidenceScore: Number  // 0.0 – 1.0
}
conversationStage: 'gathering_info' | 'evaluating' | 'completed'
```

### 5.2 Rule Engine Service
`server/services/ruleEngineService.js`

**Master function:**
```
evaluateClaim(insuranceType, policyMetadata, claimData)
  ├── evaluateHealthClaim()   — + checks diagnosis against exclusions
  ├── evaluateMobileClaim()   — + warns about FIR for theft/loss
  ├── evaluateLifeClaim()     — + requires beneficiary info
  └── evaluateVehicleClaim()  — + warns about natural calamity docs
```

**5 Criteria Checks (all types):**

| # | Check | What it does | Impact |
|---|-------|-------------|--------|
| A | Coverage Match | Is claimType in coverageItems? | → Not Eligible if no |
| B | Exclusion Match | Is claimType in exclusions? | −0.4 confidence |
| C | Waiting Period | Days since policy start > waitingPeriodDays? | → Not Eligible if no |
| D | Claim Limit | claimAmount ≤ coverageLimit? | −0.1 if near limit |
| E | Deadline Compliance | Days since incident < claimDeadlineDays? | −0.1 if near limit |

**Confidence Scoring:**
- Start at **1.0**
- Each missing required field: **−0.2**
- Exclusion match: **−0.4**
- Near coverage limit: **−0.1**
- Near deadline: **−0.1**
- Clamped to **[0.0, 1.0]**

**Required fields per type:**
| Type | Required Fields |
|------|----------------|
| health | claimType, claimAmount, incidentDate, diagnosis |
| mobile | claimType, claimAmount, incidentDate, deviceModel |
| life | claimType, claimAmount, incidentDate, beneficiary |
| vehicle | claimType, claimAmount, incidentDate, vehicleNumber |

### 5.3 Claim Input Extractor
`server/services/claimInputExtractor.js`

Extracts structured claim fields from user chat messages using regex/keyword matching:
- **claimType**: hospitalization, accident, theft, screen damage, death, collision, etc.
- **claimAmount**: Matches `₹50,000`, `Rs. 1,00,000`, `amount 50000`, any 4+ digit number
- **incidentDate**: ISO dates, DD/MM/YYYY, "10 Feb 2026"
- **diagnosis**: Matches "diagnosed with...", "condition: ..."
- **deviceModel**: Matches "device: iPhone 15"
- **vehicleNumber**: Matches Indian registration format (KA 01 AB 1234)
- **beneficiary**: Matches "beneficiary: ..." or "nominee: ..."

### 5.4 Chat Controller (Phase 3 — Rewired)
`server/controllers/chatController.js`

**New flow for `POST /api/chat`:**
```
1. Extract structured claim inputs from message → claimInputExtractor
2. Merge into ClaimSession.collectedInputs
3. Fetch Policy.structuredMetadata
4. Call ruleEngineService.evaluateClaim()
5. Store ruleEvaluation in ClaimSession
6. RAG retrieve relevant policy chunks from Pinecone
7. Pass ruleEvaluation + chunks to Gemini (updated prompt)
8. Gemini generates user-friendly explanation
9. Save messages to MongoDB
10. Return response with evaluation data
```

### 5.5 Gemini Prompt Update
When rule evaluation is available, the prompt includes:
```
—— RULE ENGINE EVALUATION ——
Status: Eligible / Not Eligible / Needs Review / Insufficient Data
Reasons: ...
Warnings: ...
Missing Inputs: ...
Confidence Score: 0.85
—— END EVALUATION ——

IMPORTANT: Explain the eligibility result clearly and professionally.
Do NOT override the rule engine decision.
```

### 5.6 Eligibility Controller (Wired Up)
`server/controllers/eligibilityController.js`

`POST /api/eligibility-check` now:
1. Fetches ClaimSession + Policy from MongoDB
2. Builds claim data from session.collectedInputs
3. Calls ruleEngineService.evaluateClaim()
4. Saves to EligibilityResult model
5. Returns structured evaluation response

---

## 6. Phase 3.5 — Automatic Metadata Extraction

**Status: ✅ Complete**

### Problem
In Phase 3, `structuredMetadata` had to be set manually. Phase 3.5 makes it automatic by using Gemini to extract metadata from indexed policy chunks.

### New Service: `policyMetadataExtractor.js`

**Functions:**
- `retrievePolicySections(policyId)` — Queries Pinecone with 5 metadata-relevant queries (coverage, exclusions, limits, waiting period, deadlines), deduplicates, and returns combined text.
- `extractStructuredMetadata(policyId)` — Sends combined text to Gemini with a strict JSON-only extraction prompt, parses response, validates, and returns sanitized metadata.
- `validateMetadata(data)` — Sanitizes raw LLM output against allowed types, array validation, numeric clamping, and defaults.

**Gemini Extraction Prompt:**
- Deterministic, JSON-only, no explanation text
- Strict format matching `Policy.structuredMetadata` schema
- Defaults: `coverageLimit: 0`, `waitingPeriodDays: 0`, `claimDeadlineDays: 30`

**Safety:**
- Strips markdown fences from Gemini output before parsing
- Falls back to `DEFAULT_METADATA` on any JSON parse error
- Falls back on Gemini failure (never crashes server)
- All errors logged cleanly

### Upload Controller Update
After Pinecone indexing, the upload flow now automatically:
```
8b. extractStructuredMetadata(policyId) → policy.structuredMetadata → save()
```
The upload response now includes `structuredMetadata` in the returned data.

---

## 7. Data Models

| Model | File | Purpose |
|-------|------|---------|
| **User** | `models/User.js` | User accounts (auth planned for Phase 5) |
| **Policy** | `models/Policy.js` | Uploaded policy documents + metadata + structuredMetadata |
| **ClaimSession** | `models/ClaimSession.js` | Claim conversations + collected inputs + rule evaluation |
| **ChatMessage** | `models/ChatMessage.js` | Individual chat messages (user/agent) |
| **EligibilityResult** | `models/EligibilityResult.js` | Saved eligibility evaluation results |

---

## 8. API Reference

| Method | Endpoint | Description | Phase |
|--------|----------|-------------|-------|
| GET | `/api/health` | Health check | 1 |
| POST | `/api/upload-policy` | Upload PDF → extract → chunk → index → extract metadata | 2→3.5 |
| POST | `/api/chat` | Chat: extract inputs → evaluate → RAG → Gemini | 2→3 |
| GET | `/api/chat/:sessionId` | Get chat history + session evaluation | 2→3 |
| POST | `/api/eligibility-check` | On-demand eligibility evaluation | 3 |
| POST | `/api/session` | Create new claim session | 1 (stub) |
| GET | `/api/session/:id` | Get session by ID | 1 (stub) |
| GET | `/api/session/user/:userId` | Get all sessions for user | 1 (stub) |

---

## 9. Services In-Depth

| Service | File | Status |
|---------|------|--------|
| `documentProcessor` | `services/documentProcessor.js` | ✅ Implemented (Phase 2) |
| `ragService` | `services/ragService.js` | ✅ Implemented (Phase 2) |
| `geminiService` | `services/geminiService.js` | ✅ Implemented (Phase 2, updated Phase 3) |
| `ruleEngineService` | `services/ruleEngineService.js` | ✅ Implemented (Phase 3) |
| `claimInputExtractor` | `services/claimInputExtractor.js` | ✅ Implemented (Phase 3) |
| `policyMetadataExtractor` | `services/policyMetadataExtractor.js` | ✅ Implemented (Phase 3.5) |
| `agentService` | `services/agentService.js` | 🔲 Stub (Phase 4) |

---

## 10. Environment Variables

| Variable | Purpose |
|----------|---------|
| `PORT` | Server port (default: 5000) |
| `MONGO_URI` | MongoDB Atlas connection string |
| `NODE_ENV` | Environment: development / production |
| `JWT_SECRET` | JWT signing key (Phase 5) |
| `PINECONE_API_KEY` | Pinecone vector DB API key |
| `PINECONE_INDEX_NAME` | Pinecone index name |
| `GEMINI_API_KEY` | Google Gemini API key |

---

## 11. Future Roadmap

| Phase | Feature | Status |
|-------|---------|--------|
| 1 | Project foundation & architecture | ✅ Done |
| 2 | RAG pipeline + Gemini integration | ✅ Done |
| 3 | Rule engine + eligibility evaluation | ✅ Done |
| 3.5 | Automatic metadata extraction via Gemini | ✅ Done |
| 4 | Advanced AI agent with memory | 🔲 Planned |
| 5 | User authentication (JWT) | 🔲 Planned |
| 6 | Frontend ↔ Backend integration | 🔲 Planned |
