import { describe, expect, it } from "vitest";
import { ChatTextBuffer } from "../src/services/chat-stream.js";
import { resolveCitations } from "../src/langchain/chains.js";
import { randomUUID } from "node:crypto";

describe("streamed chat text", () => {
  it("accumulates actual answer tokens and exposes only text content", () => {
    const buffer = new ChatTextBuffer();
    expect(buffer.consume("answer", "Connect")).toBe("Connect");
    expect(buffer.consume("answer", [{ type: "reasoning", text: "internal" }, { type: "text", text: " to VPN [1]." }])).toBe("Connect to VPN [1].");
    expect(buffer.consume("answer", [{ type: "tool", text: "private-id" }])).toBeUndefined();
  });
  it("streams only final reply nodes", () => {
    const buffer = new ChatTextBuffer();
    expect(buffer.consume("route", "internal structured response")).toBeUndefined();
    expect(buffer.consume("respond", "Hello")).toBe("Hello");
    expect(buffer.consume("answer", "Next step")).toBe("Next step");
  });
  it("maps cited passage numbers to trusted IDs and rejects invalid numbers", () => {
    const sources = ["first", "second"].map(filename => ({ chunkId: randomUUID(), documentId: randomUUID(), filename, page: 1, text: "test", score: 0.8 }));
    expect(resolveCitations("Use [2] then [1].", sources)).toEqual({
      answer: "Use [1] then [2].", sourceIds: [sources[1]!.chunkId, sources[0]!.chunkId],
    });
    expect(resolveCitations("Use [3].", sources).sourceIds).toEqual([]);
  });
});
