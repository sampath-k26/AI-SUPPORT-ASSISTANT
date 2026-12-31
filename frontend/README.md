# Northstar Helpdesk frontend

React, TypeScript, Vite, Tailwind CSS, TanStack Query and Lucide icons.

## Run locally

Start PostgreSQL and the Express backend from the backend directory, then:

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Vite forwards /api and /health to the backend at 127.0.0.1:4000. For later deployment configure VITE_API_URL using .env.example.

## Features

- AI Assistant with streamed response text and graph progress, persisted conversations, retry handling and human ticket approval.
- Workspace context for current user's saved memory, indexed documents and ticket count.
- Support ticket list, search, details and links to their originating conversations.
- Knowledge base with upload/indexing feedback, PDF retrieval, document search and page-aware citation previews.

The backend session token is scoped to this browser's local demo workspace. No NVIDIA credential is used or stored by this frontend.

## Source organization

- app: application shell and navigation
- components: reusable interface and document preview
- features: assistant, support ticket and knowledge base views
- hooks: TanStack Query workspace data and streaming chat state
- services: typed HTTP and SSE client
- types: backend response contracts
- styles: design tokens and responsive styles, alongside Tailwind

Use npm run build to check TypeScript and create the production bundle.
