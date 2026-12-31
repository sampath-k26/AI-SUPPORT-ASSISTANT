# Northstar — AI Support Assistant

An agentic IT helpdesk that answers questions from troubleshooting guides, remembers user context, and creates support tickets after human approval.

## Features

- Document-grounded answers with page-level PDF citations and streaming.
- LangGraph conditional routing, conversation checkpoints, and approval interrupts.
- Cross-conversation user memory stored in PostgreSQL.
- Support ticket creation and lookup through LangChain tools.
- PDF upload, batched Gemini vector embeddings, and pgvector retrieval.
- Responsive React helpdesk with conversation history, knowledge base, and ticket management.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query |
| Backend | Node.js, Express, TypeScript, Zod |
| Agent | LangChain.js, LangGraph.js |
| Chat model | NVIDIA Nemotron |
| Embeddings | Gemini Embedding 2 |
| Persistent data | PostgreSQL, pgvector, Drizzle ORM, PostgresSaver |
| Local database | Docker Compose |
| Deployment | Vercel Services, Neon PostgreSQL |

```mermaid
flowchart TD
  UI[React Helpdesk] --> API[Express API]
  API --> G[LangGraph]
  G --> M[Persistent memory]
  G --> R[Retrieve relevant PDF chunks]
  G --> T[Support ticket tools]
  R --> PG[(PostgreSQL / pgvector)]
  M --> PG
  T --> PG
  G --> N[NVIDIA chat model]
  R --> E[Gemini embeddings]
```

## Local development

The project is organized into independent frontend and backend directories.

1. Install the dependencies in each directory with `npm ci`.
2. In `backend/`, copy `.env.example` to `.env`. Configure the NVIDIA chat key and Gemini embedding key. Set `EMBEDDING_PROVIDER=gemini`.
3. Run `docker compose up -d --wait`, then `npm run db:migrate` and `npm run rag:seed` in the backend.
4. Run `npm run dev` in the backend (port 4000) and frontend (port 5173).
5. Open http://localhost:5173.

The five included PDFs contain fictional demo policies. Document checksums and embedding model IDs prevent duplicate ingestion.

## Deployment

Deploy the repository as one Vercel project using the included Services configuration. The React frontend and Express backend are built separately and served at the same origin.

Configure a persistent Neon PostgreSQL database and add its pooled `DATABASE_URL` and direct `DATABASE_URL_UNPOOLED` (or `DATABASE_DIRECT_URL`) to Vercel. Use the direct connection for migrations and advisory locks. Add the NVIDIA chat key and Gemini embedding key as backend secrets, plus `EMBEDDING_PROVIDER=gemini` and `GEMINI_EMBEDDING_MODEL=gemini-embedding-2`.

With the Neon CLI linked to the intended branch, run `neon deploy` to populate the ignored root `.env.local`, then run `npm run neon:prepare` from the project root. It initializes the deployment schema and transfers the locally indexed vectors. It transfers the shared guides and vectors only; local sessions, user memory, and tickets stay local.

See [backend documentation](backend/README.md) and [frontend documentation](frontend/README.md) for API details and development commands.
