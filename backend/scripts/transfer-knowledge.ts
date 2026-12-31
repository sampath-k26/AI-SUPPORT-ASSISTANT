import pg from "pg";
import { ACTIVE_EMBEDDING_MODEL } from "../src/config/env.js";
import { pool, lockPool } from "../src/db/client.js";

type SharedDocument = {
  id: string;
  filename: string;
  sha256: string;
  embedding_model: string;
  page_count: number;
  pdf: Buffer;
  created_at: Date;
};

type Chunk = {
  id: string;
  page: number;
  position: number;
  text: string;
  embedding: string;
};

const destinationUrl = process.env.DEPLOY_DATABASE_URL;
if (!destinationUrl) throw new Error("Set DEPLOY_DATABASE_URL to the initialized deployment database's direct PostgreSQL URL");

const destination = new pg.Pool({ connectionString: destinationUrl, max: 1, connectionTimeoutMillis: 20000 });
try {
  const source = await pool.query<SharedDocument>(
    "SELECT id, filename, sha256, embedding_model, page_count, pdf, created_at FROM documents WHERE owner_id IS NULL AND scope = 'global' AND embedding_model = $1 ORDER BY filename",
    [ACTIVE_EMBEDDING_MODEL],
  );
  if (!source.rows.length) throw new Error("There are no shared documents indexed with the active embedding model");
  const client = await destination.connect();
  try {
    await client.query("BEGIN");
    for (const document of source.rows) {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO documents (id, scope, filename, sha256, embedding_model, page_count, pdf, created_at)
         VALUES ($1, 'global', $2, $3, $4, $5, $6, $7)
         ON CONFLICT (scope, sha256, embedding_model) DO NOTHING RETURNING id`,
        [document.id, document.filename, document.sha256, document.embedding_model, document.page_count, document.pdf, document.created_at],
      );
      if (!inserted.rowCount) {
        console.log("Already transferred:", document.filename);
        continue;
      }
      const chunks = await pool.query<Chunk>(
        "SELECT id, page, position, text, embedding::text FROM document_chunks WHERE document_id = $1 ORDER BY page, position",
        [document.id],
      );
      if (!chunks.rows.length) throw new Error("Shared document has no indexed chunks: " + document.filename);
      for (const chunk of chunks.rows) {
        await client.query(
          "INSERT INTO document_chunks (id, document_id, page, position, text, embedding) VALUES ($1, $2, $3, $4, $5, $6::vector)",
          [chunk.id, document.id, chunk.page, chunk.position, chunk.text, chunk.embedding],
        );
      }
      console.log("Transferred:", document.filename, "(" + chunks.rows.length + " vectors)");
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
} finally {
  await Promise.all([pool.end(), lockPool.end(), destination.end()]);
}
