import { createHash } from "node:crypto";
import { extractChunks } from "./pdf.js";
import { embeddings } from "../langchain/embeddings.js";
import { findIndexed, insertDocument } from "../repositories/document.repository.js";

export async function ingestPdf(filename: string, pdf: Buffer, ownerId: string | null) {
  const scope = ownerId ?? "global";
  const sha256 = createHash("sha256").update(pdf).digest("hex");
  const indexed = await findIndexed(scope, sha256);
  if (indexed) return indexed;
  const { pageCount, chunks } = await extractChunks(pdf);
  const vectors = await embeddings.embedDocuments(chunks.map(chunk => chunk.text));
  return insertDocument({
    ownerId, scope, filename, pdf, sha256, pageCount,
    chunks: chunks.map((chunk, i) => ({ ...chunk, embedding: vectors[i]! })),
  });
}
