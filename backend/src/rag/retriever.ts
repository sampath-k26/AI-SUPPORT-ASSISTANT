import { embeddings } from "../langchain/embeddings.js";
import { hasSearchableDocuments, searchChunks } from "../repositories/document.repository.js";

export async function retrieve(userId: string, query: string) {
  if (!await hasSearchableDocuments(userId)) return [];
  return searchChunks(userId, await embeddings.embedQuery(query));
}
