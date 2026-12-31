import { ChatOpenAI } from "@langchain/openai";
import { env } from "../config/env.js";
import { HttpError } from "../middleware/errors.js";

export function getNvidiaKey(kind: "chat" | "embedding") {
  const specific = kind === "chat" ? env.NVIDIA_CHAT_API_KEY : env.NVIDIA_EMBEDDING_API_KEY;
  return specific?.trim() || env.NVIDIA_API_KEY?.trim();
}

export function requireNvidiaKey(kind: "chat" | "embedding" = "chat"): string {
  const key = getNvidiaKey(kind);
  if (!key) throw new HttpError(503, "NVIDIA " + kind + " API key is not configured");
  return key;
}

export function chatModel() {
  return new ChatOpenAI({
    apiKey: requireNvidiaKey(),
    model: env.NVIDIA_CHAT_MODEL,
    configuration: { baseURL: env.NVIDIA_BASE_URL },
    temperature: 0.2,
    maxTokens: 2500,
    timeout: 45000,
    maxRetries: 2,
    useResponsesApi: false,
    ...(env.NVIDIA_CHAT_MODEL === "nvidia/nemotron-3.5-lightning-30b-a3b"
      ? { modelKwargs: { chat_template_kwargs: { enable_thinking: false } } }
      : {}),
  });
}
