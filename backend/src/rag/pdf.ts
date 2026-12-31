import { extractText, getDocumentProxy } from "unpdf";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { HttpError } from "../middleware/errors.js";

export type PageChunk = { page: number; position: number; text: string };

const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 900, chunkOverlap: 150 });

export async function extractChunks(buffer: Buffer) {
  if (buffer.subarray(0, 5).toString() !== "%PDF-") throw new HttpError(400, "Upload a valid PDF");
  let document: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    document = await getDocumentProxy(new Uint8Array(buffer));
    if (document.numPages > 100) throw new HttpError(400, "PDF must contain at most 100 pages");
    const result = await extractText(document, { mergePages: false });
    const chunks: PageChunk[] = [];
    for (const [pageIndex, pageText] of result.text.entries()) {
      const text = pageText.trim();
      if (!text) continue;
      const parts = await splitter.splitText(text);
      for (const [position, part] of parts.entries()) {
        if (part.trim()) chunks.push({ page: pageIndex + 1, position, text: part });
      }
    }
    if (!chunks.length) throw new HttpError(400, "PDF contains no extractable text");
    return { pageCount: result.totalPages, chunks };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Could not extract text from the PDF");
  } finally {
    await document?.loadingTask.destroy();
  }
}
