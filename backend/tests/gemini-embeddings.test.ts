import { afterEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS, env } from "../src/config/env.js";
import { GeminiEmbeddings } from "../src/langchain/gemini-embeddings.js";

const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => i === 0 ? 2 : 0);
const original = { key: env.GEMINI_API_KEY, model: env.GEMINI_EMBEDDING_MODEL };

afterEach(() => {
  env.GEMINI_API_KEY = original.key;
  env.GEMINI_EMBEDDING_MODEL = original.model;
  vi.unstubAllGlobals();
});

describe("Gemini embedding adapter", () => {
  it("batches individual passages and requests a query vector in the same space", async () => {
    env.GEMINI_API_KEY = "test-only";
    env.GEMINI_EMBEDDING_MODEL = "gemini-embedding-2";
    const fetch = vi.fn(async (url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body));
      if (url.endsWith(":batchEmbedContents")) {
        expect(body.requests.map((request: { content: { parts: { text: string }[] } }) => request.content.parts[0]!.text)).toEqual([
          "title: none | text: VPN guide", "title: none | text: email policy",
        ]);
        expect(body.requests[0].outputDimensionality).toBe(EMBEDDING_DIMENSIONS);
        return Response.json({ embeddings: [{ values: vector }, { values: vector }] });
      }
      expect(body.content.parts[0].text).toBe("task: question answering | query: How do I connect?");
      return Response.json({ embedding: { values: vector } });
    });
    vi.stubGlobal("fetch", fetch);
    const embeddings = new GeminiEmbeddings();
    expect(await embeddings.embedDocuments(["VPN guide", "email policy"])).toHaveLength(2);
    expect(await embeddings.embedQuery("How do I connect?")).toEqual([1, ...Array<number>(EMBEDDING_DIMENSIONS - 1).fill(0)]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("uses the API task type with the original embedding model", async () => {
    env.GEMINI_API_KEY = "test-only";
    env.GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body));
      expect(body.taskType).toBe("QUESTION_ANSWERING");
      expect(body.content.parts[0].text).toBe("VPN help");
      return Response.json({ embedding: { values: vector } });
    }));
    await expect(new GeminiEmbeddings().embedQuery("VPN help")).resolves.toHaveLength(EMBEDDING_DIMENSIONS);
  });

  it("rejects missing API keys without sending a request", async () => {
    env.GEMINI_API_KEY = "";
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(new GeminiEmbeddings().embedQuery("VPN")).rejects.toThrow("not configured");
    expect(fetch).not.toHaveBeenCalled();
  });
});
