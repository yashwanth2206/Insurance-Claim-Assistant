<<<<<<< HEAD
# 🛡️ InsuranceClaimPro

**AI-Powered Insurance Claim Assistant** — A scalable MERN stack platform for intelligent policy analysis, claim processing, and eligibility evaluation using RAG and Google Gemini.

---

## 📋 Project Objective

Build a full-stack system that supports:

- **Policy Document Upload** — Upload and parse insurance documents (PDF)
- **RAG-Based Retrieval** — Semantic search across policy content using HuggingFace embeddings + Pinecone
- **AI Conversational Agent** — Chat with Gemini-powered AI that understands your policy details
- **Rule-Based Eligibility Engine** — Automated claim evaluation against policy rules *(Phase 3)*
- **Claim Session Management** — Track conversations, evaluations, and history

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React + Vite)                  │
│   Landing — Upload Policy — AI Chat — Dashboard                 │
└──────────────────────────┬──────────────────────────────────────┘
                           │ REST API
┌──────────────────────────▼──────────────────────────────────────┐
│                     BACKEND (Node.js + Express)                  │
│                                                                  │
│   ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐    │
│   │ Upload Ctrl   │  │ Chat Ctrl    │  │ Session/Elig Ctrl  │    │
│   └──────┬───────┘  └──────┬───────┘  └────────────────────┘    │
│          │                 │                                     │
│   ┌──────▼───────┐  ┌──────▼───────┐  ┌────────────────────┐    │
│   │ docProcessor │  │ ragService   │  │ geminiService      │    │
│   │ (pdf-parse)  │  │ (Pinecone +  │  │ (Gemini 2.0 Flash) │    │
│   │              │  │  MiniLM)     │  │                    │    │
│   └──────────────┘  └──────────────┘  └────────────────────┘    │
└──────────────────────────┬──────────────────────────────────────┘
                           │
           ┌───────────────┼───────────────┐
           ▼               ▼               ▼
    ┌────────────┐  ┌────────────┐  ┌────────────┐
    │  MongoDB   │  │  Pinecone  │  │  Gemini    │
    │  Atlas     │  │  (Vector)  │  │  API       │
    └────────────┘  └────────────┘  └────────────┘
```

### Data Flow

1. **Upload**: PDF → `documentProcessor` (extract + chunk) → `ragService` (embed + index in Pinecone) → MongoDB (save metadata)
2. **Chat**: User query → `ragService` (embed query + retrieve top-3 chunks) → `geminiService` (generate context-aware response) → MongoDB (save messages)

---

## 🧩 Third-Party Integrations

| Service | Purpose | Package |
|---------|---------|---------|
| **MongoDB Atlas** | Primary database for users, policies, sessions, messages | `mongoose` |
| **Pinecone** | Vector database for policy document embeddings | `@pinecone-database/pinecone` |
| **HuggingFace** | Local sentence-transformer embeddings (MiniLM, 384-dim) | `@xenova/transformers` |
| **Google Gemini** | LLM for AI chat responses (gemini-2.0-flash) | `@google/generative-ai` |
| **pdf-parse** | PDF text extraction | `pdf-parse` |

---

## 📁 Project Structure

```
InsuranceClaimPro/
├── client/                    # React frontend (Vite)
│   └── src/
│       ├── components/        # Navbar, Footer, Sidebar
│       ├── pages/             # Landing, Upload, Chat, Dashboard
│       ├── App.jsx            # Root component + routing
│       └── index.css          # Global design system
│
├── server/                    # Node.js + Express backend
│   ├── config/db.js           # MongoDB connection
│   ├── controllers/
│   │   ├── uploadController.js   # Upload → Extract → Chunk → Index
│   │   ├── chatController.js     # Query → Retrieve → Generate
│   │   ├── eligibilityController.js
│   │   └── sessionController.js
│   ├── middleware/errorHandler.js
│   ├── models/
│   │   ├── User.js, Policy.js, ClaimSession.js
│   │   ├── ChatMessage.js, EligibilityResult.js
│   ├── routes/                # Express route definitions
│   ├── services/
│   │   ├── documentProcessor.js  # PDF parsing + chunking
│   │   ├── ragService.js         # Pinecone + embeddings
│   │   ├── geminiService.js      # Gemini LLM integration
│   │   ├── agentService.js       # Future agent logic
│   │   └── ruleEngineService.js  # Future rule engine
│   ├── uploads/               # Uploaded policy files
│   ├── server.js              # Express entry point
│   └── .env                   # Environment variables
│
└── README.md
```

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/upload-policy` | Upload PDF → extract → chunk → index in Pinecone |
| POST | `/api/chat` | Send message → RAG retrieval → Gemini response |
| GET | `/api/chat/:sessionId` | Get chat history for a session |
| POST | `/api/eligibility-check` | Run eligibility evaluation *(placeholder)* |
| POST | `/api/session` | Create new claim session |
| GET | `/api/session/:id` | Get session by ID |
| GET | `/api/session/user/:userId` | Get all sessions for user |

---

## 🔑 Environment Variables

Create a `.env` file in `server/` (never commit this file):

```env
PORT=5000
MONGO_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/insurance-claim-pro
NODE_ENV=development
JWT_SECRET=your_jwt_secret_key_here
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_INDEX_NAME=insurance-policies
GEMINI_API_KEY=your_gemini_api_key
```

### How to get API keys:

| Key | Where to get it |
|-----|----------------|
| `MONGO_URI` | [MongoDB Atlas](https://cloud.mongodb.com) → Create cluster → Connect → Get connection string |
| `PINECONE_API_KEY` | [Pinecone Console](https://app.pinecone.io) → API Keys |
| `GEMINI_API_KEY` | [Google AI Studio](https://aistudio.google.com/apikey) → Create API key |

> ⚠️ **Security**: Never commit `.env` to version control. The `.gitignore` already excludes it.

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- MongoDB Atlas account (or local MongoDB)
- Pinecone account (free tier available)
- Google AI Studio API key (free tier available)

### Backend Setup
```bash
cd server
npm install
# Copy .env.example to .env and fill in your API keys
cp .env.example .env
npm run dev
```

### Frontend Setup
```bash
cd client
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and the backend API at `http://localhost:5000`.

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, React Router v7 |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Vector DB | Pinecone (cloud, serverless) |
| Embeddings | HuggingFace all-MiniLM-L6-v2 (local, 384-dim) |
| LLM | Google Gemini 2.0 Flash |
| File Upload | Multer |
| Security | Helmet, CORS |

---

## 🔮 Future Roadmap

| Phase | Feature | Status |
|-------|---------|--------|
| 1 | Project foundation & architecture | ✅ Done |
| 2 | RAG pipeline + Gemini integration | ✅ Done |
| 3 | Rule-based eligibility engine | 🔲 Planned |
| 4 | Advanced AI agent with memory | 🔲 Planned |
| 5 | User authentication (JWT) | 🔲 Planned |
| 6 | Frontend ↔ Backend integration | 🔲 Planned |

---

## 📄 License

ISC
=======
# InsuranceClaimAssistant
>>>>>>> 5b2f4461a82ea70cb8e29c70e69f302f214d64b9
