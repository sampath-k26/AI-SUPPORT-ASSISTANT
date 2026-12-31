import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../services/api";
import type { Conversation, Message, Session, StreamEvent } from "../types/api";
import { keys } from "./useWorkspace";

type FailedSend = { threadId: string; message: string; requestId: string };
type Run = {
  threadId: string;
  busy: boolean;
  text: string;
  status: string;
  optimistic?: Message;
  error?: string;
  failedSend?: FailedSend;
};

export function useChat(session: Session, activeId: string | null, selectThread: (id: string) => void) {
  const client = useQueryClient();
  const { userId, token } = session;
  const [run, setRun] = useState<Run | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const busyRef = useRef(false);
  const conversation = useQuery<Conversation>({
    queryKey: keys.conversation(userId, activeId),
    queryFn: () => api.conversation(token, activeId!),
    enabled: Boolean(activeId),
    refetchOnWindowFocus: false,
  });

  function refresh(id: string) {
    void client.invalidateQueries({ queryKey: keys.threads(userId) });
    void client.invalidateQueries({ queryKey: keys.memory(userId) });
    void client.invalidateQueries({ queryKey: keys.tickets(userId) });
    void client.invalidateQueries({ queryKey: keys.conversation(userId, id) });
  }

  async function execute(id: string, action: (emit: (event: StreamEvent) => void) => Promise<Conversation>, outgoing?: FailedSend) {
    const optimistic = outgoing ? { id: outgoing.requestId, role: "user" as const, content: outgoing.message } : undefined;
    setRun({ threadId: id, busy: true, text: "", status: "Connecting to assistant", optimistic });
    try {
      const snapshot = await action(event => {
        if (event.type === "text") setRun(prev => prev?.threadId === id ? { ...prev, text: event.text } : prev);
        if (event.type === "status") setRun(prev => prev?.threadId === id ? { ...prev, status: event.message } : prev);
      });
      client.setQueryData(keys.conversation(userId, id), snapshot);
      setRun(null);
    } catch (error) {
      setRun({ threadId: id, busy: false, text: "", status: "", optimistic, failedSend: outgoing,
        error: error instanceof Error ? error.message : "Unable to complete request" });
    } finally {
      refresh(id);
    }
  }

  async function send(message: string) {
    if (busyRef.current || !message.trim()) return;
    busyRef.current = true;
    setStartError("");
    try {
      let id = activeId;
      if (!id) {
        setStarting(true);
        const firstLine = message.trim().split("\n")[0];
        const title = firstLine.length > 65 ? firstLine.slice(0, 62).replace(/\s+\S*$/, "") + "…" : firstLine;
        const thread = await api.createThread(token, title);
        id = thread.id;
        client.setQueryData<Conversation>(keys.conversation(userId, id), {
          threadId: id, messages: [], requestId: null, pendingApproval: null, canRetry: false,
        });
        selectThread(id);
        setStarting(false);
      }
      const outgoing = { threadId: id, message: message.trim(), requestId: crypto.randomUUID() };
      await execute(id, emit => api.send(token, id, outgoing.message, outgoing.requestId, emit), outgoing);
    } catch (error) {
      setStartError(error instanceof Error ? error.message : "Unable to start conversation");
    } finally {
      setStarting(false);
      busyRef.current = false;
    }
  }

  async function retry() {
    if (busyRef.current || !activeId) return;
    busyRef.current = true;
    try {
      const failed = run?.threadId === activeId ? run.failedSend : undefined;
      if (failed) {
        await execute(activeId, emit => api.send(token, activeId, failed.message, failed.requestId, emit), failed);
      } else if (conversation.data?.canRetry) {
        await execute(activeId, emit => api.retry(token, activeId, emit));
      } else {
        setRun(null);
        await conversation.refetch();
      }
    } finally {
      busyRef.current = false;
    }
  }

  async function approve(approved: boolean) {
    if (busyRef.current || !activeId || !conversation.data?.pendingApproval) return;
    busyRef.current = true;
    const draftId = conversation.data.pendingApproval.requestId;
    try {
      await execute(activeId, emit => api.approval(token, activeId, draftId, approved, emit));
    } finally {
      busyRef.current = false;
    }
  }

  const visible = run?.threadId === activeId ? run : null;
  const messages = conversation.data?.messages ?? [];
  return {
    conversation, send, retry, approve,
    busy: starting || Boolean(run?.busy),
    messages: visible?.optimistic && !messages.some(message => message.id === visible.optimistic!.id)
      ? [...messages, visible.optimistic] : messages,
    text: visible?.text ?? "",
    status: starting ? "Starting conversation" : visible?.status ?? "Working on your request",
    error: visible?.error || startError,
    clearError: () => { setRun(null); setStartError(""); },
  };
}
