import { Embeddings } from "@langchain/core/embeddings";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { EMBEDDING_DIMENSIONS, env } from "../config/env.js";
import { HttpError } from "../middleware/errors.js";

const vectorSchema = z.object({ values: z.array(z.number().finite()).length(EMBEDDING_DIMENSIONS) });
const singleResponse = z.object({ embedding: vectorSchema });
const batchResponse = z.object({ embeddings: z.array(vectorSchema) });
const baseURL = "https://generativelanguage.googleapis.com/v1beta/models/";

type InputType = "query" | "passage";

export class GeminiEmbeddings extends Embeddings {
  constructor() {
    super({});
  }

  private item(text: string, type: InputType) {
    const legacy = env.GEMINI_EMBEDDING_MODEL === "gemini-embedding-001";
    const formatted = legacy ? text
      : type === "query" ? "task: question answering | query: " + text : "title: none | text: " + text;
    return {
      model: "models/" + env.GEMINI_EMBEDDING_MODEL,
      content: { parts: [{ text: formatted }] },
      outputDimensionality: EMBEDDING_DIMENSIONS,
      ...(legacy ? { taskType: type === "query" ? "QUESTION_ANSWERING" : "RETRIEVAL_DOCUMENT" } : {}),
    };
  }

  private async request(method: "embedContent" | "batchEmbedContents", body: unknown): Promise<unknown> {
    const key = env.GEMINI_API_KEY?.trim();
    if (!key) throw new HttpError(503, "Gemini embedding API key is not configured");
    for (let attempt = 0; attempt < 3; attempt++) {
      let response: Response;
      try {
        response = await fetch(baseURL + env.GEMINI_EMBEDDING_MODEL + ":" + method, {
          method: "POST",
          headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30000),
        });
      } catch {
        throw new HttpError(503, "Gemini embedding service could not be reached");
      }
      if (response.ok) return response.json();
      if (response.status === 429 || response.status >= 500) {
        const seconds = Number(response.headers.get("retry-after") ?? "");
        if (attempt < 2 && seconds <= 10) {
          await delay(Math.max(seconds * 1000, 1000 * 2 ** attempt));
          continue;
        }
        throw new HttpError(response.status === 429 ? 429 : 503,
          response.status === 429 ? "Gemini embedding rate limit reached. Try again later." : "Gemini embedding service is temporarily unavailable");
      }
      throw new HttpError(502, "Gemini embedding request failed (" + response.status + ")");
    }
    throw new HttpError(502, "Gemini embedding request failed");
  }

  private normalize(values: number[]) {
    const norm = Math.hypot(...values);
    if (!norm) throw new HttpError(502, "Gemini returned an empty embedding");
    return values.map(value => value / norm);
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += 16) {
      const batch = texts.slice(start, start + 16);
      const result = batchResponse.safeParse(await this.request("batchEmbedContents", {
        requests: batch.map(text => this.item(text, "passage")),
      }));
      if (!result.success || result.data.embeddings.length !== batch.length) {
        throw new HttpError(502, "Gemini returned incomplete embeddings");
      }
      vectors.push(...result.data.embeddings.map(item => this.normalize(item.values)));
    }
    return vectors;
  }

  async embedQuery(text: string): Promise<number[]> {
    const result = singleResponse.safeParse(await this.request("embedContent", this.item(text, "query")));
    if (!result.success) throw new HttpError(502, "Gemini returned an invalid embedding");
    return this.normalize(result.data.embedding.values);
  }
}
