import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { lockPool, pool } from "../db/client.js";
import { migrate } from "../db/migrate.js";
import { ingestPdf } from "./ingest.js";

try {
  await migrate();
  const directory = resolve("knowledge-base");
  for (const filename of (await readdir(directory)).filter(name => name.endsWith(".pdf")).sort()) {
    const document = await ingestPdf(filename, await readFile(join(directory, filename)), null);
    console.log("Indexed", document.filename, "(" + document.pageCount + " pages)");
  }
} finally {
  await Promise.all([pool.end(), lockPool.end()]);
}
