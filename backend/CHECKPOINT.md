# Backend checkpoint

The backend and frontend implementations are complete. Local PostgreSQL, Express and React development servers are running. Live RAG is verified using Gemini embeddings and NVIDIA chat.

## Verified
- TypeScript compilation and type checking pass.
- Fifteen Vitest tests pass, including HTTP integration through real Docker PostgreSQL, pgvector, LangChain structured responses and LangGraph checkpointing using a controlled provider endpoint.
- The live NVIDIA chat model produced a valid ticket/intent decision, extracted macOS into persistent memory, resumed an approval after the API restarted, created exactly one ticket, and remembered macOS in a new conversation.
- The live chat model generated a cited answer about the attachment limit using the actual email troubleshooting PDF passage.
- All five two-page sample PDFs parse and split correctly.

- The React frontend has AI chat, conversation history, memory context, tickets, PDF upload, citation preview and mobile navigation.
- The live browser test verified multiple incremental text SSE events, ticket approval, saved memory, ticket list and detail dialog, knowledge-base input validation and mobile layout.
- The frontend production build passes.

## Runtime configuration
- Docker Compose project: ai-helpdesk-agent
- PostgreSQL port: 55432
- Express API port: 4000
- React/Vite frontend port: 5173
- Chat model: nvidia/nemotron-3.5-lightning-30b-a3b
- Embedding provider: Gemini (configurable; NVIDIA remains available)
- Embedding model: gemini-embedding-2
- Chat and embedding keys are stored separately in the ignored local .env (permissions 0600).

## Live RAG verification complete
- Gemini Embedding 2 successfully indexed all five shared sample PDFs (10 pages, 20 vectors of 1120 dimensions).
- Browser verification retrieved the email policy and produced the correct 25 MB attachment limit with page-one citations and streamed NVIDIA output.
- A disposable PDF uploaded through the frontend was indexed by Gemini and retrieved in a new chat. After a routing fix for explicitly requested source documents, the answer contained the exact test booking code with a page-one citation.
- The source PDF visibly rendered in the citation preview.
- Disposable test users, documents, and conversations were removed; the original five shared PDFs remain indexed.
- NVIDIA is used only for LLM calls and Gemini is used only for embeddings. Existing vectors are reused on server restarts.

Local commands and API contracts are in README.md.
