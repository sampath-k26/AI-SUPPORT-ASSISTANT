import { randomUUID } from "node:crypto";
import { Command } from "@langchain/langgraph";
import { checkpointer } from "../db/migrate.js";
import { buildGraph } from "../langgraph/graph.js";
import type { HelpdeskState } from "../langgraph/state.js";
import { requireThread, touchThread, withThreadLock } from "../repositories/thread.repository.js";
import { HttpError } from "../middleware/errors.js";
import { ChatTextBuffer, type ChatStreamEvent } from "./chat-stream.js";
import { requireNvidiaKey } from "../langchain/model.js";

const graph = buildGraph(checkpointer);
const configFor = (threadId: string) => ({ configurable: { thread_id: threadId } });

type Emit = (event: ChatStreamEvent) => void;

const progress: Record<string, string> = {
  loadMemory: "Understanding your request",
  route: "Checking conversation context",
  retrieve: "Drafting an answer from documents",
  prepareTicket: "Preparing ticket for your approval",
  saveMemory: "Working on your request",
};

async function runGraph(input: Parameters<typeof graph.invoke>[0], threadId: string, emit?: Emit) {
  const config = configFor(threadId);
  if (!emit) return graph.invoke(input, config);
  const buffer = new ChatTextBuffer();
  emit({ type: "status", message: "Loading conversation" });
  for await (const [mode, chunk] of await graph.stream(input, {
    ...config, streamMode: ["messages", "updates"],
  })) {
    if (mode === "messages") {
      const [message, metadata] = chunk as [
        { content?: string | { type?: string; text?: string }[] },
        { langgraph_node?: string },
      ];
      const text = buffer.consume(metadata.langgraph_node ?? "", message.content ?? "");
      if (text) emit({ type: "text", text });
    } else if (mode === "updates") {
      for (const name of Object.keys(chunk)) {
        const status = progress[name];
        if (status) emit({ type: "status", message: status });
      }
    }
  }
}


async function snapshot(threadId: string) {
  const state = await graph.getState(configFor(threadId));
  const values = state.values as Partial<HelpdeskState>;
  const pending = state.tasks.some(task => task.interrupts.length > 0);
  return {
    threadId,
    messages: values.messages ?? [],
    requestId: values.requestId ?? null,
    pendingApproval: pending ? values.draft : null,
    canRetry: !pending && state.next.length > 0,
  };
}

export async function getConversation(userId: string, threadId: string) {
  const thread = await requireThread(userId, threadId);
  return { thread, ...await snapshot(threadId) };
}

export async function sendMessage(userId: string, threadId: string, message: string, requestId: string = randomUUID(), emit?: Emit) {
  await requireThread(userId, threadId);
  return withThreadLock(threadId, async () => {
    const previous = await snapshot(threadId);
    if (previous.requestId === requestId) {
      if (previous.messages.find(item => item.id === requestId)?.content !== message) {
        throw new HttpError(409, "This request ID was used for another message");
      }
      if (!previous.canRetry) return previous;
      requireNvidiaKey();
      await runGraph(null, threadId, emit);
    } else {
      if (previous.messages.some(item => item.id === requestId)) {
        throw new HttpError(409, "This request ID was already used");
      }
      if (previous.pendingApproval) throw new HttpError(409, "Resolve the pending ticket approval first");
      if (previous.canRetry) throw new HttpError(409, "Retry the previous message first");
      requireNvidiaKey();
      await runGraph({
        userId, threadId, requestId, messages: [{ id: requestId, role: "user", content: message }],
      }, threadId, emit);
    }
    await touchThread(threadId);
    return snapshot(threadId);
  });
}

export async function approveTicket(userId: string, threadId: string, draftId: string, approved: boolean, emit?: Emit) {
  await requireThread(userId, threadId);
  return withThreadLock(threadId, async () => {
    const previous = await snapshot(threadId);
    if (!previous.pendingApproval || previous.pendingApproval.requestId !== draftId) {
      throw new HttpError(409, "No matching pending ticket approval");
    }
    await runGraph(new Command({ resume: approved }), threadId, emit);
    await touchThread(threadId);
    return snapshot(threadId);
  });
}

export async function retryConversation(userId: string, threadId: string, emit?: Emit) {
  await requireThread(userId, threadId);
  return withThreadLock(threadId, async () => {
    const previous = await snapshot(threadId);
    if (!previous.canRetry) throw new HttpError(409, "No failed conversation step to retry");
    await runGraph(null, threadId, emit);
    await touchThread(threadId);
    return snapshot(threadId);
  });
}
