import { randomUUID } from "node:crypto";
import { and, eq, isNull, or, desc, cosineDistance, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { chunks, documents } from "../db/schema.js";
import { ACTIVE_EMBEDDING_MODEL } from "../config/env.js";
import type { PageChunk } from "../rag/pdf.js";

const summary = {
  id: documents.id,
  filename: documents.filename,
  ownerId: documents.ownerId,
  pageCount: documents.pageCount,
  createdAt: documents.createdAt,
};

const accessible = (userId: string) => or(isNull(documents.ownerId), eq(documents.ownerId, userId));

export async function findIndexed(scope: string, sha256: string) {
  const [document] = await db.select(summary).from(documents).where(and(
    eq(documents.scope, scope), eq(documents.sha256, sha256),
    eq(documents.embeddingModel, ACTIVE_EMBEDDING_MODEL),
  ));
  return document;
}

export async function insertDocument(input: {
  ownerId: string | null; scope: string; filename: string; sha256: string;
  pdf: Buffer; pageCount: number; chunks: (PageChunk & { embedding: number[] })[];
}) {
  const { chunks: pageChunks, ...document } = input;
  return db.transaction(async tx => {
    const [inserted] = await tx.insert(documents).values({
      id: randomUUID(), ...document, embeddingModel: ACTIVE_EMBEDDING_MODEL,
    }).onConflictDoNothing().returning(summary);
    if (!inserted) {
      const [existing] = await tx.select(summary).from(documents).where(and(
        eq(documents.scope, input.scope), eq(documents.sha256, input.sha256),
        eq(documents.embeddingModel, ACTIVE_EMBEDDING_MODEL),
      ));
      return existing!;
    }
    for (let offset = 0; offset < pageChunks.length; offset += 50) {
      await tx.insert(chunks).values(pageChunks.slice(offset, offset + 50).map(chunk => ({
        id: randomUUID(), documentId: inserted.id, ...chunk,
      })));
    }
    return inserted;
  });
}

export function listDocuments(userId: string) {
  return db.select(summary).from(documents).where(and(accessible(userId), eq(documents.embeddingModel, ACTIVE_EMBEDDING_MODEL))).orderBy(desc(documents.createdAt));
}

export async function findDocument(userId: string, id: string) {
  const [doc] = await db.select({ ...summary, pdf: documents.pdf }).from(documents)
    .where(and(eq(documents.id, id), accessible(userId)));
  return doc;
}

export async function hasSearchableDocuments(userId: string) {
  const [document] = await db.select({ id: documents.id }).from(documents)
    .where(and(accessible(userId), eq(documents.embeddingModel, ACTIVE_EMBEDDING_MODEL))).limit(1);
  return Boolean(document);
}

export async function searchChunks(userId: string, query: number[], count = 5) {
  const similarity = sql<number>`1 - (${cosineDistance(chunks.embedding, query)})`;
  return db.select({
    chunkId: chunks.id, documentId: documents.id, filename: documents.filename,
    page: chunks.page, text: chunks.text, score: similarity,
  }).from(chunks).innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(and(accessible(userId), eq(documents.embeddingModel, ACTIVE_EMBEDDING_MODEL)))
    .orderBy(desc(similarity)).limit(count);
}

export type RetrievedChunk = Awaited<ReturnType<typeof searchChunks>>[number];
