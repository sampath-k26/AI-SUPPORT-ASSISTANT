import type { Request, RequestHandler, Response } from "express";
import { HttpError } from "../middleware/errors.js";
import type { ChatStreamEvent } from "../services/chat-stream.js";
import { z } from "zod";
import { approveTicket, getConversation, retryConversation, sendMessage } from "../services/chat.service.js";
import { createThread, listThreads } from "../repositories/thread.repository.js";

const threadParams = z.object({ threadId: z.uuid() });

type ChatSnapshot = Awaited<ReturnType<typeof sendMessage>>;

async function respond(req: Request, res: Response, run: (emit?: (event: ChatStreamEvent) => void) => Promise<ChatSnapshot>) {
  if (!req.get("accept")?.includes("text/event-stream")) {
    res.json(await run());
    return;
  }
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  const write = (event: ChatStreamEvent | { type: "done"; snapshot: ChatSnapshot } | { type: "error"; message: string; status: number }) => {
    if (!res.destroyed && !res.writableEnded) res.write("data: " + JSON.stringify(event) + "\n\n");
  };
  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(": heartbeat\n\n");
  }, 15000);
  try {
    const snapshot = await run(write);
    write({ type: "done", snapshot });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof HttpError ? error.message : "The request could not be completed. Please try again.";
    console.error("Chat stream failed:", error instanceof Error ? error.name : "Unknown error");
    write({ type: "error", status, message });
  } finally {
    clearInterval(heartbeat);
    if (!res.destroyed) res.end();
  }
}

export const createThreadHandler: RequestHandler = async (req, res) => {
  const { title } = z.object({ title: z.string().trim().min(1).max(120).default("New conversation") }).parse(req.body ?? {});
  res.status(201).json(await createThread(res.locals.userId, title));
};

export const listThreadsHandler: RequestHandler = async (_req, res) => {
  res.json(await listThreads(res.locals.userId));
};

export const getThreadHandler: RequestHandler = async (req, res) => {
  const { threadId } = threadParams.parse(req.params);
  res.json(await getConversation(res.locals.userId, threadId));
};

export const sendMessageHandler: RequestHandler = async (req, res) => {
  const { threadId } = threadParams.parse(req.params);
  const { message, requestId } = z.object({
    message: z.string().trim().min(1).max(3000),
    requestId: z.uuid().optional(),
  }).parse(req.body);
  await respond(req, res, emit => sendMessage(res.locals.userId, threadId, message, requestId, emit));
};

export const approveHandler: RequestHandler = async (req, res) => {
  const { threadId } = threadParams.parse(req.params);
  const { draftId, approved } = z.object({ draftId: z.uuid(), approved: z.boolean() }).parse(req.body);
  await respond(req, res, emit => approveTicket(res.locals.userId, threadId, draftId, approved, emit));
};

export const retryHandler: RequestHandler = async (req, res) => {
  const { threadId } = threadParams.parse(req.params);
  await respond(req, res, emit => retryConversation(res.locals.userId, threadId, emit));
};
