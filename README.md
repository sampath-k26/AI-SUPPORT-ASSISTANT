# Northstar — AI Support Assistant

Northstar is an agentic IT helpdesk that answers questions using company troubleshooting PDFs, remembers user context across conversations, and creates support tickets after human approval. It is a full-stack TypeScript project demonstrating LLM integration, LangChain, LangGraph, retrieval-augmented generation (RAG), persistent memory, and streaming.

**[Try the live application](https://ai-support-assistant-ebon.vercel.app/)** · [API health](https://ai-support-assistant-ebon.vercel.app/health) · [Project architecture](docs/architecture.md) · [Deployment guide](docs/deployment.md)

## What you can do

- Ask IT policy and troubleshooting questions, receive streamed answers, and open the cited PDF pages.
- Upload a text-based PDF from the knowledge base. The backend extracts text, generates embeddings, and makes the document searchable.
- Share context such as your operating system or device and have it recalled in a new conversation.
- Request a support ticket, review the proposed ticket, and approve or decline it. Approved tickets appear in the support workspace.
- Resume conversation history, interrupted approval workflows, and failed graph steps using persisted state.

The live demo contains five fictional Northstar guides covering VPN, Wi-Fi, email, account access, and software installation. It starts with 10 pages and 20 indexed vectors.

### Try the workflow

| Action | Example |
| --- | --- |
| Grounded answer | Ask “What is the maximum email attachment size in the company email policy?” The guide specifies 25 MB. |
| Persistent memory | Tell the assistant “I use macOS.” Start a new conversation and ask which operating system you use. |
| Human approval | Ask “My VPN keeps timing out. Please create a support ticket.” Review and approve the draft. |
| PDF ingestion | Upload a text-based PDF in Knowledge base, wait for indexing, and ask a question about it. |

## Architecture

```mermaid
flowchart TD
    UI[React workspace] -->|HTTP and SSE| API[Express API]
    API --> G[LangGraph workflow]
    G --> L[LangChain and NVIDIA Nemotron]
    G --> M[User memory and checkpoints]
    G --> R[RAG retrieval]
    G --> T[Ticket tools and approval]
    API --> P[PDF ingestion and chunking]
    P --> E[Gemini embeddings]
    R --> E
    P --> DB[(PostgreSQL and pgvector)]
    R --> DB
    M --> DB
    T --> DB
```

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query |
| Backend | Node.js 24, Express, TypeScript, Zod, Drizzle ORM |
| Agent orchestration | LangChain.js, LangGraph.js, PostgresSaver |
| Chat model | NVIDIA `nvidia/nemotron-3.5-lightning-30b-a3b` |
| Embeddings | Gemini `gemini-embedding-2`, 1120 dimensions |
| PDF parsing | unpdf and LangChain text splitters |
| Database | PostgreSQL 17 locally, pgvector, Neon PostgreSQL in production |
| Hosting | Vercel Services with the frontend and API on one origin |

The document ingestion pipeline runs during initial seeding and whenever a user uploads a PDF. The query pipeline runs when LangGraph routes a request to RAG. Conversation checkpoints and cross-conversation user memory are stored separately in PostgreSQL.

## Repository structure

```text
AI-SUPPORT-ASSISTANT/
├── backend/
│   ├── src/
│   │   ├── routes/         # Express API routes
│   │   ├── controllers/    # HTTP handlers and input validation
│   │   ├── services/       # Conversation orchestration and streaming
│   │   ├── repositories/   # Drizzle database access
│   │   ├── db/             # PostgreSQL schema, migrations, connection pools
│   │   ├── langchain/      # LLM chains and embedding providers
│   │   ├── langgraph/      # State, routing and graph nodes
│   │   ├── rag/            # PDF extraction, ingestion and retrieval
│   │   ├── memory/         # User profile facts
│   │   └── tools/          # Support ticket tools
│   ├── knowledge-base/     # Five sample PDFs
│   ├── scripts/            # Knowledge transfer and integration checks
│   └── tests/              # Unit and integration tests
├── frontend/
│   └── src/               # App, features, components, hooks and API client
├── docs/                  # Architecture and deployment documentation
├── neon.ts                # Neon PostgreSQL branch configuration
└── vercel.json            # Frontend/backend hosting and routing
```

## Run locally

Install Node.js 24 and Docker Desktop. Obtain a [NVIDIA API key](https://build.nvidia.com/) for chat and a [Gemini API key](https://aistudio.google.com/apikey) for embeddings.

```sh
git clone https://github.com/sampath-k26/AI-SUPPORT-ASSISTANT.git
cd AI-SUPPORT-ASSISTANT
npm ci
npm --prefix backend ci
npm --prefix frontend ci
cd backend
# Create .env if it does not already exist.
test -f .env || cp .env.example .env
```

Set these values in `backend/.env`. Keep the existing local `DATABASE_URL` for the Docker database.

```dotenv
NVIDIA_CHAT_API_KEY=your_nvidia_key
NVIDIA_CHAT_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b
EMBEDDING_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_key
GEMINI_EMBEDDING_MODEL=gemini-embedding-2
```

From `backend/`, start PostgreSQL, migrate the schema, seed the PDF guides, and run the API.

```sh
docker compose up -d --wait
npm run db:migrate
npm run rag:seed
npm run dev
```

In a separate terminal, run `npm run dev` from `frontend/`. Open [http://localhost:5173](http://localhost:5173). The frontend proxies API requests to port 4000. The Docker database persists on port 55432.

## Build, test and verify

Run these commands from the repository root.

```sh
npm run build
npm test
RUN_DB_TESTS=1 npm test
```

The database integration test requires the running local PostgreSQL container. It uses a controlled model endpoint. For real-provider checks with the seeded knowledge base, run `npm run test:live` from `backend/`.

The production implementation has been verified with 15 passing tests, successful frontend and backend builds, a live Neon-backed memory and approval flow, and streaming RAG answers with PDF citations and upload/indexing through the deployed frontend.

## Deployment

The production app runs on Vercel with persistent Neon PostgreSQL in AWS US East (N. Virginia). Vercel is connected to this GitHub repository. Pushes to `main` trigger a production deployment.

The initial cloud database was migrated with `npm run neon:prepare`. The script copies the shared, previously embedded guides from local PostgreSQL into Neon, reusing their vectors and preserving the local database. The full setup and environment variable reference are in the [deployment guide](docs/deployment.md).

## Documentation

- [Architecture and data flow](docs/architecture.md) — RAG, LangGraph, memory, streaming and database design
- [Deployment guide](docs/deployment.md) — Docker, Neon, Vercel, configuration and verification
- [Backend API and development](backend/README.md)
- [Frontend implementation and development](frontend/README.md)

This application is a learning and portfolio demo with fictional IT policies and browser-scoped demo sessions. AI provider credentials and database connection strings are configured on the server.
