# Deployment guide

**[Production application](https://ai-support-assistant-ebon.vercel.app/)**

[Live API health](https://ai-support-assistant-ebon.vercel.app/health) · [Repository README](../README.md) · [Architecture](architecture.md)

The application is deployed as one Vercel project with two services. Vercel serves the Vite frontend and the Express API on the same origin. Neon PostgreSQL provides persistent storage with pgvector for document embeddings and LangGraph checkpoint tables. The Express function is configured for Washington, D.C. (`iad1`), matching the Neon database in AWS US East (`us-east-1`).

## 1. Prepare the local knowledge base

Follow the [local development instructions](../README.md#run-locally) to install dependencies and configure the backend with NVIDIA chat and Gemini embeddings.

Run these commands from the backend directory.

```sh
docker compose up -d --wait
npm run db:migrate
npm run rag:seed
```

This creates the local tables and indexes the five included guides. Keep the Docker database running while migrating the existing index to Neon. The script in the next section reuses existing embeddings, saving unnecessary API calls.

## 2. Configure Neon PostgreSQL

Create a Neon project with a PostgreSQL database and a `production` branch in US East (N. Virginia). The project uses Neon PostgreSQL and pgvector. The included [`neon.ts`](../neon.ts) configures the branch policy.

Install the Neon CLI, then link the repository to the chosen project and branch. Replace the organization and project placeholders with the IDs from your Neon dashboard.

```sh
npm i -g neon@latest
# Run these from the repository root.
neon init -y --org-id YOUR_NEON_ORG_ID --project-id YOUR_NEON_PROJECT_ID --branch production --services postgres
neon deploy
```

The Neon CLI writes the cloud credentials to the ignored root `.env.local`. Keep `backend/.env` pointed at the local Docker database; it supplies the source connection and configured model for the transfer.

```sh
npm run neon:prepare
```

The script validates that the Neon pooled and direct URLs point to the same database and that the local index uses Gemini Embedding 2. It applies the application schema and LangGraph migrations, then copies the locally indexed shared PDFs and vectors into Neon. Repeating it skips documents already transferred. It transfers the shared knowledge base while keeping user sessions, private uploads, local conversation history, memory and tickets in their original database.

## 3. Configure the Vercel project

Import the GitHub repository at its root and select `main` as the production branch. Keep [`vercel.json`](../vercel.json) in the repository root. It defines the services, frontend build output and path rewrites shown below.

| Request path | Service |
| --- | --- |
| `/api/*` | Express backend |
| `/health` | Express backend |
| Other paths | Vite frontend |

The backend exports the Express app from `backend/src/app.ts`. Local development runs `backend/src/server.ts`, which applies the database migration and starts a listening server. The cloud database schema is prepared separately before deploying the API.

Configure the following production environment variables in Vercel Project Settings. The secret values are available to the deployed API through its environment.

| Variable | Purpose | Example or expected value |
| --- | --- | --- |
| `DATABASE_URL` | Neon pooled connection for normal queries | Pooled connection string from Neon |
| `DATABASE_URL_UNPOOLED` | Neon direct connection used for migrations and session advisory locks | Direct connection string from Neon |
| `NVIDIA_CHAT_API_KEY` | NVIDIA chat API credential | Secret |
| `NVIDIA_CHAT_MODEL` | NVIDIA chat model | `nvidia/nemotron-3.5-lightning-30b-a3b` |
| `GEMINI_API_KEY` | Gemini embedding API credential | Secret |
| `EMBEDDING_PROVIDER` | Embedding service selection | `gemini` |
| `GEMINI_EMBEDDING_MODEL` | Embedding model matching the migrated vectors | `gemini-embedding-2` |

`DATABASE_DIRECT_URL` is also supported as an optional alternative variable for the direct URL. Leave `VITE_API_URL` empty for the included same-origin routing. `PDF_UPLOAD_MAX_BYTES` defaults to 4 MiB on Vercel and 10 MiB locally; this limit is published by the API health endpoint.

Use the per-environment Vercel secrets configuration. Keep populated `.env` and `.env.local` files out of Git. The live demo does not require copying provider API keys into the frontend.

## 4. Build and deploy

Before pushing changes, run the project checks from the repository root.

```sh
npm run build
RUN_DB_TESTS=1 npm test
```

The database test requires the local Docker container. Vercel builds each service from its own directory using the committed configuration. The GitHub repository is connected to the current production project. Pushing to `main` triggers an automatic production deployment.

For manual deployment, the Vercel CLI can be linked once and used from the repository root:

```sh
npx vercel@latest login
npx vercel@latest link
npx vercel@latest deploy --prod
```

When changing database schema, apply the migration to the intended cloud database before publishing code that depends on it. The database and indexed guides persist across redeployments.

## 5. Verify production

Check the deployment status in Vercel and ensure that the production domain is assigned to the expected Git commit. Test the API health endpoint.

```sh
curl -f https://ai-support-assistant-ebon.vercel.app/health
```

The current configuration returns this response.

```json
{"status":"ok","aiConfigured":true,"maxPdfBytes":4194304}
```

This endpoint checks database connectivity and whether the AI keys are configured. Verify actual AI functionality in the UI with the following steps.

1. Open the deployed application and confirm the knowledge base lists the five shared guides and 10 pages.
2. Ask about the company's email attachment limit. Confirm a streamed answer of 25 MB and open a citation for the relevant PDF page.
3. Upload a text-based PDF and confirm indexing completes. Ask a question from the uploaded document.
4. Tell the assistant which operating system you use, then ask it about the OS in a second conversation.
5. Request a ticket, verify a draft is displayed, approve it, and inspect the resulting ticket.

### Verified baseline

| Check | Result |
| --- | --- |
| Frontend and Express build | Passed |
| Full local test suite | 15 passed |
| Neon schema, vector extension and checkpoint migration | Passed |
| Shared knowledge base | Five PDFs, 10 pages, 20 vectors of 1120 dimensions |
| Live provider RAG and citation preview | Passed in Vercel frontend |
| PDF upload and Gemini indexing | Passed in Vercel frontend |
| Persistent memory and ticket approval | Passed against Neon, including API restart |
| Production `/health` | HTTP 200 |

The first production deployment exposed an incompatible native canvas dependency in the PDF parser. PDF text extraction now uses unpdf, which was verified by uploading and indexing a document in the Vercel frontend. The backend runs on Node.js 24 and the production function region matches the database region.
