export interface Session {
  userId: string;
  token: string;
}

export interface Thread {
  id: string;
  userId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface Citation {
  documentId: string;
  filename: string;
  page: number;
  chunkId: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
}

export interface TicketDraft {
  requestId: string;
  title: string;
  description: string;
}

export interface Conversation {
  threadId: string;
  messages: Message[];
  requestId: string | null;
  pendingApproval: TicketDraft | null;
  canRetry: boolean;
}

export interface Ticket {
  id: string;
  userId: string;
  threadId: string;
  requestId: string;
  title: string;
  description: string;
  status: "open";
  createdAt: string;
}

export interface KnowledgeDocument {
  id: string;
  filename: string;
  ownerId: string | null;
  pageCount: number;
  createdAt: string;
}

export interface Memory {
  operatingSystem?: string;
  device?: string;
  preferredName?: string;
}

export interface Health {
  status: "ok";
  aiConfigured: boolean;
  maxPdfBytes?: number;
}

export type StreamEvent =
  | { type: "status"; message: string }
  | { type: "text"; text: string }
  | { type: "done"; snapshot: Conversation }
  | { type: "error"; message: string; status: number };
