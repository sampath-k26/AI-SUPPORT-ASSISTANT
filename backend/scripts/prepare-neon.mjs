import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const backend = fileURLToPath(new URL("../", import.meta.url));
const local = parseEnv(await readFile(new URL("../.env", import.meta.url), "utf8"));
const neon = parseEnv(await readFile(new URL("../../.env.local", import.meta.url), "utf8"));
const pooled = neon.DATABASE_URL;
const direct = neon.DATABASE_URL_UNPOOLED;

if (!pooled || !direct || !local.DATABASE_URL) {
  throw new Error("Expected Neon pooled/direct URLs in .env.local and the local Docker DATABASE_URL in backend/.env");
}
const pooledUrl = new URL(pooled);
const directUrl = new URL(direct);
if (!pooledUrl.hostname.endsWith(".neon.tech") || !directUrl.hostname.endsWith(".neon.tech")
    || !pooledUrl.hostname.includes("-pooler") || directUrl.hostname.includes("-pooler")
    || pooledUrl.hostname.replace("-pooler", "") !== directUrl.hostname
    || pooledUrl.pathname !== directUrl.pathname) {
  throw new Error("Neon pooled and direct URLs must point to the same database");
}
if (local.EMBEDDING_PROVIDER !== "gemini" || local.GEMINI_EMBEDDING_MODEL !== "gemini-embedding-2") {
  throw new Error("The local knowledge base must use the same Gemini embedding model as the deployment");
}

function run(script, extraEnv) {
  const result = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", script], {
    cwd: backend,
    stdio: "inherit",
    env: { ...process.env, ...local, ...extraEnv },
  });
  if (result.status !== 0) throw new Error("Failed to run " + script);
}

console.log("Initializing the linked Neon database...");
run("db:migrate", {
  DATABASE_URL: pooled,
  DATABASE_URL_UNPOOLED: direct,
  DATABASE_DIRECT_URL: direct,
});
console.log("Transferring only shared, already-indexed guides from the local database...");
run("rag:transfer", {
  DATABASE_URL: local.DATABASE_URL,
  DATABASE_URL_UNPOOLED: local.DATABASE_URL_UNPOOLED ?? "",
  DATABASE_DIRECT_URL: local.DATABASE_DIRECT_URL ?? "",
  DEPLOY_DATABASE_URL: direct,
});
console.log("Neon database schema and shared knowledge base are ready.");
