import { PDFParse } from "pdf-parse";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { HttpError } from "../middleware/errors.js";

export type PageChunk = { page: number; position: number; text: string };

const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 900, chunkOverlap: 150 });

export async function extractChunks(buffer: Buffer) {
  if (buffer.subarray(0, 5).toString() !== "%PDF-") throw new HttpError(400, "Upload a valid PDF");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const chunks: PageChunk[] = [];
    if (result.total > 100) throw new HttpError(400, "PDF must contain at most 100 pages");
    for (const page of result.pages) {
      const text = page.text.trim();
      if (!text) continue;
      const parts = await splitter.splitText(text);
      for (const [position, part] of parts.entries()) {
        if (part.trim()) chunks.push({ page: page.num, position, text: part });
      }
    }
    if (!chunks.length) throw new HttpError(400, "PDF contains no extractable text");
    return { pageCount: result.total, chunks };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Could not extract text from the PDF");
  } finally {
    await parser.destroy();
  }
}
