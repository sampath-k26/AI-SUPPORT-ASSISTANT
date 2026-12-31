import { readFile, readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { extractChunks } from "../src/rag/pdf.js";

describe("knowledge base PDFs", () => {
  it("extracts text from each page of all five guides", async () => {
    const files = (await readdir("knowledge-base")).filter(file => file.endsWith(".pdf"));
    expect(files).toHaveLength(5);
    for (const file of files) {
      const result = await extractChunks(await readFile("knowledge-base/" + file));
      expect(result.pageCount).toBe(2);
      expect(new Set(result.chunks.map(chunk => chunk.page))).toEqual(new Set([1, 2]));
      expect(result.chunks.every(chunk => chunk.text.length > 0 && chunk.text.length <= 900)).toBe(true);
    }
  });

  it("rejects a non-PDF input", async () => {
    await expect(extractChunks(Buffer.from("not a PDF"))).rejects.toThrow("valid PDF");
  });
});
