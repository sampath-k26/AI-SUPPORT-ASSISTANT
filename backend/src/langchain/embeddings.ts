import { Embeddings } from "@langchain/core/embeddings";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { EMBEDDING_DIMENSIONS, env } from "../config/env.js";
import { HttpError } from "../middleware/errors.js";
import { getNvidiaKey, requireNvidiaKey } from "./model.js";
import { GeminiEmbeddings } from "./gemini-embeddings.js";

const responseSchema = z.object({
  data: z.array(z.object({
    index: z.number().int().nonnegative(),
    embedding: z.array(z.number().finite()).length(EMBEDDING_DIMENSIONS),
  })),
});

export class NvidiaEmbeddings extends Embeddings {
  constructor() {
    super({});
  }

  private async request(input: string[], inputType: "query" | "passage") {
    const apiKey = requireNvidiaKey("embedding");
    for (let attempt = 0; attempt < 3; attempt++) {
      let response: Response;
      try {
        response = await fetch(env.NVIDIA_BASE_URL.replace(/\/$/, "") + "/embeddings", {
          method: "POST",
          headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: env.NVIDIA_EMBEDDING_MODEL,
            input,
            input_type: inputType,
            encoding_format: "float",
            dimensions: EMBEDDING_DIMENSIONS,
            truncate: "NONE",
          }),
          signal: AbortSignal.timeout(45000),
        });
      } catch {
        throw new HttpError(503, "NVIDIA embedding service could not be reached");
      }
      if (response.ok) {
        const data = responseSchema.parse(await response.json()).data;
        const ordered = data.sort((a, b) => a.index - b.index);
        if (ordered.length !== input.length || ordered.some((item, i) => item.index !== i)) {
          throw new HttpError(502, "NVIDIA returned incomplete embeddings");
        }
        return ordered.map(item => item.embedding);
      }
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        await delay(Math.min(10000, 1000 * 2 ** attempt));
        continue;
      }
      const detail = await response.text();
      if (detail.includes("DEGRADED") || response.status >= 500) {
        throw new HttpError(503, "NVIDIA embedding model is temporarily unavailable");
      }
      throw new HttpError(response.status === 429 ? 429 : 502, "NVIDIA embedding request failed (" + response.status + ")");
    }
    throw new HttpError(502, "NVIDIA embedding request failed");
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += 16) {
      vectors.push(...await this.request(texts.slice(start, start + 16), "passage"));
    }
    return vectors;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.request([text], "query");
    return vector!;
  }
}

export function hasEmbeddingKey() {
  return env.EMBEDDING_PROVIDER === "gemini"
    ? Boolean(env.GEMINI_API_KEY?.trim())
    : Boolean(getNvidiaKey("embedding"));
}

export const embeddings = env.EMBEDDING_PROVIDER === "gemini" ? new GeminiEmbeddings() : new NvidiaEmbeddings();
