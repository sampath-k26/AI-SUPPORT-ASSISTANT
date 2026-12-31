import type { Citation, Conversation, Health, KnowledgeDocument, Memory, Session, StreamEvent, Thread, Ticket } from "../types/api";

const base = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const sessionKey = "northstar.helpdesk.session";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

async function responseError(response: Response) {
  const body = await response.json().catch(() => null);
  return new ApiError(typeof body?.error === "string" ? body.error : "Unable to complete request", response.status);
}

async function request<T>(path: string, token?: string, body?: unknown): Promise<T> {
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  if (body !== undefined && !(body instanceof FormData)) headers.set("Content-Type", "application/json");
  const response = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  if (!response.ok) throw await responseError(response);
  return response.json() as Promise<T>;
}

export async function ensureSession(): Promise<Session> {
  const saved = localStorage.getItem(sessionKey);
  if (saved) {
    try {
      const session = JSON.parse(saved) as Session;
      if (session.token && session.userId) {
        await request<Memory>("/api/memory", session.token);
        return session;
      }
    } catch (error) {
      if (error instanceof ApiError && error.status !== 401) throw error;
      if (!(error instanceof ApiError) && !(error instanceof SyntaxError)) throw error;
    }
  }
  const session = await request<Session>("/api/sessions", undefined, {});
  localStorage.setItem(sessionKey, JSON.stringify(session));
  return session;
}

async function stream(path: string, token: string, body: unknown, onEvent: (event: StreamEvent) => void) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await responseError(response);
  if (!response.headers.get("Content-Type")?.includes("text/event-stream") || !response.body) {
    const snapshot = await response.json() as Conversation;
    onEvent({ type: "done", snapshot });
    return snapshot;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let snapshot: Conversation | undefined;

  try {
    while (true) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      let boundary: number;
      while ((boundary = pending.indexOf("\n\n")) !== -1) {
        const block = pending.slice(0, boundary);
        pending = pending.slice(boundary + 2);
        const data = block.split("\n").filter(line => line.startsWith("data:")).map(line => line.slice(5).trim()).join("\n");
        if (!data) continue;
        const event = JSON.parse(data) as StreamEvent;
        if (event.type === "error") throw new ApiError(event.message, event.status);
        onEvent(event);
        if (event.type === "done") snapshot = event.snapshot;
      }
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (!snapshot) throw new Error("Connection interrupted. Retry to recover your conversation.");
  return snapshot;
}

export const api = {
  health: () => request<Health>("/health"),
  threads: (token: string) => request<Thread[]>("/api/threads", token),
  memory: (token: string) => request<Memory>("/api/memory", token),
  tickets: (token: string) => request<Ticket[]>("/api/tickets", token),
  documents: (token: string) => request<KnowledgeDocument[]>("/api/documents", token),
  createThread: (token: string, title: string) => request<Thread>("/api/threads", token, { title }),
  conversation: (token: string, id: string) => request<Conversation & { thread: Thread }>("/api/threads/" + id, token),
  send: (token: string, id: string, message: string, requestId: string, onEvent: (event: StreamEvent) => void) =>
    stream("/api/threads/" + id + "/messages", token, { message, requestId }, onEvent),
  approval: (token: string, id: string, draftId: string, approved: boolean, onEvent: (event: StreamEvent) => void) =>
    stream("/api/threads/" + id + "/approval", token, { draftId, approved }, onEvent),
  retry: (token: string, id: string, onEvent: (event: StreamEvent) => void) =>
    stream("/api/threads/" + id + "/retry", token, {}, onEvent),
  upload: (token: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<KnowledgeDocument>("/api/documents", token, form);
  },
  pdf: async (token: string, id: string) => {
    const response = await fetch(base + "/api/documents/" + id, { headers: { Authorization: "Bearer " + token } });
    if (!response.ok) throw await responseError(response);
    return response.blob();
  },
};

export type DocumentTarget = Pick<Citation, "documentId" | "filename" | "page">;
