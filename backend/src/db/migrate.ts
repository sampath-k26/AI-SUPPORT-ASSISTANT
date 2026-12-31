import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { lockPool, pool } from "./client.js";

export const checkpointer = new PostgresSaver(pool);

export async function migrate() {
  const sql = await readFile(resolve("src/db/migrations/0001_initial.sql"), "utf8");
  const client = await lockPool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(12938472)");
    await client.query(sql);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  await new PostgresSaver(lockPool).setup();
}

if (process.argv[1]?.endsWith("/migrate.ts") || process.argv[1]?.endsWith("/migrate.js")) {
  try {
    await migrate();
    console.log("Database and LangGraph checkpoint tables are ready.");
  } finally {
    await Promise.all([pool.end(), lockPool.end()]);
  }
}
