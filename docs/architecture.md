# Project architecture

[Live application](https://ai-support-assistant-ebon.vercel.app/) · [Repository README](../README.md) · [Deployment guide](deployment.md)

## Purpose

Northstar demonstrates an agentic workflow for IT support. The application retrieves evidence from documents, uses an LLM to generate grounded answers, stores user facts and conversation state, and allows an explicit human approval before creating a support ticket. The React workspace exposes conversations, ticket management and the PDF knowledge base.

## Request handling and separation of concerns

```mermaid
flowchart LR
    Browser[React UI] --> Routes[Express routes and session middleware]
    Routes --> Controller[Request validation and controllers]
    Controller --> Service[Chat service]
    Service --> Graph[LangGraph]
    Graph --> Chains[LangChain prompts and models]
    Graph --> Retrieval[RAG retriever]
    Graph --> Tools[Ticket tools]
    Graph --> Memory[Memory repository]
    Controller --> Ingest[PDF ingestion]
    Retrieval --> Repo[Repositories]
    Tools --> Repo
    Memory --> Repo
    Ingest --> Repo
    Repo --> DB[(PostgreSQL and pgvector)]
    Graph --> Checkpoint[PostgresSaver]
    Checkpoint --> DB
```

- [`backend/src/routes`](../backend/src/routes) defines HTTP routes and protected endpoints. [`controllers`](../backend/src/controllers) validate request data and write JSON or Server-Sent Events (SSE).
- [`services`](../backend/src/services) handles conversation lifecycle, retries, approval resumption and streaming. [`langgraph`](../backend/src/langgraph) owns workflow state and conditional edges.
- [`langchain`](../backend/src/langchain) defines the structured routing chain, grounded-answer chain, NVIDIA chat client and embedding adapters. [`rag`](../backend/src/rag) extracts, indexes and retrieves PDF content.
- [`repositories`](../backend/src/repositories) encapsulates PostgreSQL operations through Drizzle. [`db`](../backend/src/db) defines the schema, connection pools and migrations.
- [`frontend/src/features`](../frontend/src/features) contains individual workspace views. [`hooks`](../frontend/src/hooks) manages query caching and chat state. [`services/api.ts`](../frontend/src/services/api.ts) handles typed HTTP and SSE requests.

## LangGraph workflow

Each request uses a thread-specific checkpoint. The graph loads saved user memory, classifies the request with a structured LLM response, and merges explicitly extracted facts into the profile.

```mermaid
flowchart TD
    Start([Start]) --> Load[Load user memory]
    Load --> Route[Route conversation]
    Route --> Save[Save user facts]
    Save --> Intent{Intent}
    Intent -->|Technical or policy question| Retrieve[Retrieve PDF chunks]
    Retrieve --> Answer[Generate grounded answer and validate citations]
    Answer --> End([End])
    Intent -->|Clarify or respond| Respond[Answer using conversation context]
    Respond --> End
    Intent -->|Ticket lookup| Lookup[Lookup ticket]
    Lookup --> End
    Intent -->|Create ticket| Draft[Prepare ticket draft]
    Draft --> Interrupt[Pause for human approval]
    Interrupt --> Approval{Resume with decision}
    Approval -->|Approved| Create[Create ticket with stable request ID]
    Approval -->|Declined| Cancel[Confirm cancellation]
    Create --> End
    Cancel --> End
```

The route chain returns a typed intent, search query, ticket details and memory facts. The approval node calls LangGraph `interrupt()` and persists the draft. `Command({ resume: approved })` restarts the paused workflow when the user responds. A unique ticket request ID, duplicate-message checks and per-thread PostgreSQL advisory locks protect retries and concurrent updates.

## Retrieval-augmented generation (RAG)

### PDF ingestion

The five included guides are in [`backend/knowledge-base`](../backend/knowledge-base). They are fictional and cover common IT policies. The initial seed runs explicitly with `npm run rag:seed` in the backend. A new PDF uploaded through the UI goes through the same ingestion service immediately.

1. Validate the PDF signature and file limits (as configured, up to 100 pages). The production upload limit is 4 MiB.
2. Compute a SHA-256 checksum and look for an existing document with the same scope, checksum and embedding model. If it exists, return its existing indexed record.
3. Open the document using unpdf, which uses a serverless-compatible PDF.js build. Extract text page by page and retain page numbers.
4. Split each page with LangChain `RecursiveCharacterTextSplitter` using a 900-character chunk size and 150-character overlap.
5. Send chunks to Gemini `gemini-embedding-2` in batches of up to 16 items. Validate and normalize the returned 1120-dimensional vectors.
6. Store the original PDF in PostgreSQL `bytea`, along with document metadata, page-numbered chunks and pgvector embeddings. Insert the document and chunks in a transaction.

Five guides, 10 pages and 20 vectors were seeded initially. Shared guides are visible to every demo session. Uploaded PDFs belong to the session's user and are available only through that user's authorized API requests.

### Retrieval and generation

```mermaid
flowchart LR
    Question[User question] --> Route[LangGraph search decision]
    Route --> Embed[Gemini query embedding]
    Embed --> Search[pgvector cosine similarity search]
    Index[(Document chunks)] --> Search
    Search --> Context[Authorized passages with page numbers]
    Context --> Generate[NVIDIA Nemotron grounded-answer chain]
    Generate --> Validate[Validate citation IDs]
    Validate --> SSE[Stream answer and final citations]
```

The LLM produces a standalone search query. If accessible documents exist, the retriever generates a query embedding and runs cosine similarity search in PostgreSQL, returning up to five chunks from the active embedding model. The search includes shared guides and the current user's documents. The selected text passages, conversation and saved context become the grounding input for NVIDIA Nemotron.

The answer chain requests cited answers from retrieved evidence. The graph verifies returned citation IDs against retrieved chunks. If retrieval or citation validation cannot provide sufficient evidence, the assistant asks for context or offers a support ticket.

The UI displays source buttons with the document name and page. Selecting a source uses the authorized PDF endpoint to load the original document and open the relevant page.

### Model configuration

Production uses NVIDIA `nvidia/nemotron-3.5-lightning-30b-a3b` exclusively for chat and Gemini `gemini-embedding-2` for document and query embeddings. The application also supports configurable NVIDIA embeddings. Embedding model IDs are stored with each document so search uses vectors from the active model. Changing the embedding model requires re-indexing documents with that model.

## Memory and persistent storage

| Data | Storage and role |
| --- | --- |
| `users` | Demo user identifiers and SHA-256 session token hashes. |
| `user_memory` | JSONB profile facts, currently operating system, device and preferred name. Shared by the user's threads. |
| `threads` | User-owned conversation identifiers, titles and timestamps. |
| LangGraph checkpoint tables | Thread-specific conversation state, graph progress and pending approval interrupts via `PostgresSaver`. |
| `tickets` | User-owned support tickets linked to the originating thread, with a unique request ID. |
| `documents` | Original PDF bytes, owner, scope, checksum, embedding model and page count. |
| `document_chunks` | Page number, position, passage text and `vector(1120)` embedding. |

Conversation history is checkpointed by thread. Profile memory is stored separately by user, allowing context learned in one conversation to be recalled in another. PostgreSQL persists this data across API restarts and Vercel deployments.

Local development uses the pgvector PostgreSQL 17 image and a Docker volume. Cloud production uses Neon with pooled connections for normal queries and a direct connection for migration and session-level advisory locks.

## Streaming and UI state

The frontend sends `Accept: text/event-stream` for conversation messages, approval and retry. The Express chat controller streams JSON payloads as SSE `data:` events.

| Event | Purpose |
| --- | --- |
| `status` | User-facing progress as the graph moves through its nodes. |
| `text` | Cumulative assistant response text from LangGraph message streaming. |
| `done` | Final persisted conversation snapshot with validated citations or pending approval. |
| `error` | Recoverable API or graph failure notification. |

The service buffers visible text from response nodes and streams user-facing updates. The frontend applies the final snapshot, refreshes relevant TanStack Query caches and provides retry actions. JSON responses are also supported by the same API endpoints.

## Scope and verification

The app uses browser-scoped demo sessions and protected routes with bearer-token authentication. Session tokens are generated by the API, only their hashes are stored in PostgreSQL, and the frontend keeps the token in its own browser storage. The server uses session ownership to scope threads, tickets, memory and private uploads. AI keys and cloud database credentials live in server environment variables.

The test suite contains graph, streaming, PDF, embedding-adapter and HTTP/database integration scenarios. The production deployment was verified by uploading and indexing a PDF, obtaining a streamed answer grounded in the email guide, and opening its page citation. A Neon-backed live smoke test also verified ticket approval across an API restart and memory recall in a new conversation.

See the [backend API reference](../backend/README.md) for endpoint payloads and the [deployment guide](deployment.md) for environment variables and operational commands.
