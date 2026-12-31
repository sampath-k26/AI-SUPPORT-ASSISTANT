import { Annotation } from "@langchain/langgraph";
import type { UserMemory } from "../db/schema.js";
import type { Decision } from "../langchain/chains.js";
import type { RetrievedChunk } from "../repositories/document.repository.js";

export type Citation = {
  documentId: string;
  filename: string;
  page: number;
  chunkId: string;
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
};

export type TicketDraft = { requestId: string; title: string; description: string };

export const GraphState = Annotation.Root({
  userId: Annotation<string>(),
  threadId: Annotation<string>(),
  requestId: Annotation<string>(),
  messages: Annotation<Message[]>({
    reducer: (previous, incoming) => [...previous, ...incoming],
    default: () => [],
  }),
  profile: Annotation<UserMemory>({ reducer: (_old, value) => value, default: () => ({}) }),
  decision: Annotation<Decision | null>({ reducer: (_old, value) => value, default: () => null }),
  sources: Annotation<RetrievedChunk[]>({ reducer: (_old, value) => value, default: () => [] }),
  draft: Annotation<TicketDraft | null>({ reducer: (_old, value) => value, default: () => null }),
  approved: Annotation<boolean>({ reducer: (_old, value) => value, default: () => false }),
});

export type HelpdeskState = typeof GraphState.State;

export function formatHistory(state: HelpdeskState) {
  return JSON.stringify(state.messages.slice(-12).map(({ role, content }) => ({ role, content })));
}
