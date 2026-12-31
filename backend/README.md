# AI Helpdesk Agent — backend

A stateful IT support agent built with Express, TypeScript, LangChain, LangGraph, NVIDIA Nemotron, Gemini embeddings, and PostgreSQL/pgvector. The five included fictional guides are the initial knowledge base.

[Live application](https://ai-support-assistant-ebon.vercel.app/) · [API health](https://ai-support-assistant-ebon.vercel.app/health) · [Project architecture](../docs/architecture.md) · [Deployment guide](../docs/deployment.md)

## Run locally

Requirements: Node.js 24, Docker Desktop, an NVIDIA chat API key, and a Gemini embedding API key for the production-equivalent configuration.

From the backend directory:

```sh
npm ci
test -f .env || cp .env.example .env
```

Edit `.env` and configure the NVIDIA chat key using a developer key from https://build.nvidia.com/. The chat model defaults to `nvidia/nemotron-3.5-lightning-30b-a3b`.

Choose the embedding provider independently:
- `EMBEDDING_PROVIDER=gemini`, `GEMINI_API_KEY=<your key>`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-2` (default Gemini model).
- `EMBEDDING_PROVIDER=nvidia`, `NVIDIA_EMBEDDING_API_KEY=<your key>`, `NVIDIA_EMBEDDING_MODEL=nvidia/nemotron-3.5-embed-1b`.

Gemini uses the synchronous batch embedding API for document chunks and the single-content API for each query. The embedding model is persisted with every document index; switching models requires re-indexing. Existing PDF citations remain accessible. Both providers generate 1120-dimensional vectors compatible with the current PostgreSQL schema. Configure the same provider and model in local development and deployment to reuse indexed vectors. Restart after configuration changes.

After configuring `.env`, start the database, apply the schema, seed the knowledge base and run the API.

```sh
docker compose up -d --wait
npm run db:migrate
npm run rag:seed
npm run dev
```

Seeding extracts page-numbered text from the files in `knowledge-base/` using unpdf, splits it into chunks and embeds the chunks. Repeating the command reuses indexed content. It uses 1120-dimensional vectors with model-appropriate query and document formats. The embedding model can be changed to a model supporting the same dimension, then the documents must be indexed again. The chat model is configurable independently.

The local database listens on 127.0.0.1:55432 and persists in a Docker volume. The API listens on 127.0.0.1:4000. Stop the database with `docker compose stop` and resume with `docker compose up -d`.

## Architecture

```text
HTTP routes → controllers → chat service / ingestion service
                               ├── LangGraph → LangChain model, tools, RAG
                               ├── repositories → Drizzle ORM → PostgreSQL
                               └── PostgresSaver → persistent checkpoints
```

Graph nodes load a user profile, classify the current request, save explicit memory facts, then choose a branch for retrieval, clarification, ticket lookup, or ticket creation approval. Retrieval uses page-aware PDF chunks and pgvector cosine similarity; answers carry only retrieved chunk IDs verified by the graph. The ticket creation branch pauses via LangGraph's `interrupt()` before calling the ticket tool.

Conversation state is stored by LangGraph's PostgreSQL checkpointer. Long-term memory is stored separately in `user_memory` and keyed by user, so a new thread can use the same profile. Ticket creation uses a stable request identifier so retries do not create duplicates.

## API

Create a session once and keep the returned token. The server stores only the token hash. Send `Authorization: Bearer <token>` to every protected endpoint. A session token identifies the same user across conversations; creating a new session creates a separate user.

| Method | Path | Input / purpose |
| --- | --- | --- |
| GET | /health | Database status and whether an AI key is configured |
| POST | /api/sessions | Create a demo user and session token |
| GET | /api/memory | Read the saved long-term profile |
| POST | /api/threads | JSON `{ "title": "VPN troubleshooting" }` |
| GET | /api/threads | List conversations |
| GET | /api/threads/:threadId | Messages, pending approval, retry state |
| POST | /api/threads/:threadId/messages | JSON `{ "message": "...", "requestId": "<UUID>" }` |
| POST | /api/threads/:threadId/approval | JSON `{ "draftId": "<pendingApproval.requestId>", "approved": true }` |
| POST | /api/threads/:threadId/retry | Resume a failed graph step |
| GET | /api/tickets | List own tickets |
| GET | /api/tickets/:ticketId | Get own ticket |
| GET | /api/documents | List shared seed guides and own uploads |
| POST | /api/documents | Multipart upload, field `file` (text PDF, up to 10 MB locally (4 MB on Vercel by default) and 100 pages) |
| GET | /api/documents/:documentId | Retrieve an authorized PDF for a citation |

Message and approval responses contain the conversation snapshot:

```json
{
  "threadId": "uuid",
  "messages": [
    { "id": "uuid", "role": "user", "content": "How do I connect to VPN?" },
    {
      "id": "uuid", "role": "assistant", "content": "Follow the guide [1].",
      "citations": [{ "documentId": "uuid", "filename": "vpn-troubleshooting.pdf", "page": 1, "chunkId": "uuid" }]
    }
  ],
  "requestId": "uuid",
  "pendingApproval": null,
  "canRetry": false
}
```

For streaming, send `Accept: text/event-stream` to the message, approval, or retry POST route. The response emits SSE `data:` events with JSON payloads. The stream sends safe progress updates (`type: status`), cumulative visible response text (`type: text`), and the final checkpoint snapshot (`type: done`). Errors are returned as `type: error` events after streaming begins. Internal tool arguments are never forwarded as raw text. The frontend replaces provisional text with the final validated snapshot, retaining citations and pending approvals.

Clients should reuse the same message request ID when retrying a failed request. For an interrupted ticket, display its saved draft and POST approval or rejection. An approval request is tied to the exact draft ID.

## Try the demo

1. Create a session and a thread.
2. Send "I use macOS. How can I connect to the company VPN?"
3. Check that the answer cites the VPN guide and that GET /api/memory includes the OS.
4. Send "It still times out. Please create a support ticket."
5. Confirm the returned draft. The ticket is created only on POST /approval.
6. Start a second thread and ask "Which operating system do I use?" with the same session token.

The generated Northstar guides are fictional, with sample policies intended for learning and demonstration.

## Verification

```sh
npm run typecheck
npm test
npm run build
RUN_DB_TESTS=1 npm test
npm run test:live  # uses the configured NVIDIA chat model and seeded documents when available
```

Unit tests cover PDF ingestion and the graph's RAG, routing, memory and approval behavior. Integration tests use the real Docker database and a controlled test model endpoint. The live smoke test uses the configured NVIDIA chat model, the active embedding provider and the seeded documents. All 15 tests passed with the local database integration enabled.

## Production deployment with Neon

Keep local `.env` for the Docker database. Store cloud credentials separately during setup, and add the following server-side environment variables to Vercel:

- `DATABASE_URL`: pooled Neon connection URL
- `DATABASE_URL_UNPOOLED`: direct Neon connection URL (for migrations and session advisory locks). `DATABASE_DIRECT_URL` is also supported.
- `NVIDIA_CHAT_API_KEY` and `NVIDIA_CHAT_MODEL`
- `EMBEDDING_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-2`

From the repository root, run `neon deploy` with the Neon project linked, then run `npm run neon:prepare`. The preparation script reads the cloud URLs from root `.env.local`, applies the cloud schema and LangGraph migrations, and runs `rag:transfer` using the local database as its source. It reuses previously generated embeddings and copies only shared guides. Local and cloud credentials remain separate.

The deployed Express app is exported from `src/app.ts` and hosted alongside the Vite frontend on Vercel Services. The database uses pooled connections at runtime and direct connections for migrations and advisory locks. See the [deployment guide](../docs/deployment.md) for the complete workflow.

The API publishes the upload size limit in `/health`; it defaults to 10 MiB locally and 4 MiB on Vercel to fit the default function request limit. Specify `PDF_UPLOAD_MAX_BYTES` only if the deployment accepts a different limit.
