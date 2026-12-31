import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pool, lockPool } from "../dist/db/client.js";
import { checkpointer } from "../dist/db/migrate.js";
import { groundAnswer } from "../dist/langchain/chains.js";
import { extractChunks } from "../dist/rag/pdf.js";
import { requireNvidiaKey } from "../dist/langchain/model.js";

requireNvidiaKey("chat");
const portReservation = createServer();
portReservation.listen(0, "127.0.0.1");
await once(portReservation, "listening");
const port = portReservation.address().port;
await new Promise(resolve => portReservation.close(resolve));

let server;
let userId;
let token;
const threads = [];
const base = "http://127.0.0.1:" + port;

async function start() {
  server = spawn(process.execPath, ["dist/server.js"], {
    env: { ...process.env, PORT: String(port) },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error("API process stopped before becoming healthy");
    try {
      const response = await fetch(base + "/health");
      if (response.ok) return;
    } catch {
      // Process is still starting.
    }
    await wait(200);
  }
  throw new Error("API did not become healthy");
}

async function stop() {
  if (server && server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill("SIGTERM");
    await exited;
  }
}

async function call(path, data) {
  const headers = token ? { authorization: "Bearer " + token } : {};
  if (data !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(base + path, {
    method: data === undefined ? "GET" : "POST",
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(120000),
  });
  const result = await response.json();
  assert.ok(response.ok, path + " status " + response.status + ": " + JSON.stringify(result));
  return result;
}

async function thread() {
  const created = await call("/api/threads", {});
  threads.push(created.id);
  return created.id;
}

try {
  await start();
  const session = await call("/api/sessions", {});
  token = session.token;
  userId = session.userId;
  const first = await thread();

  const pending = await call("/api/threads/" + first + "/messages", {
    message: "I use macOS, and my VPN keeps timing out. Please create a support ticket.",
  });
  assert.ok(pending.pendingApproval, "Expected a ticket draft requiring approval");
  assert.equal((await call("/api/memory")).operatingSystem.toLowerCase(), "macos");
  assert.equal((await call("/api/tickets")).length, 0);
  console.log("PASS: live model routed ticket request and extracted long-term memory");

  await stop();
  await start();
  const recovered = await call("/api/threads/" + first);
  assert.equal(recovered.pendingApproval.requestId, pending.pendingApproval.requestId);
  await call("/api/threads/" + first + "/approval", { approved: true, draftId: pending.pendingApproval.requestId });
  const tickets = await call("/api/tickets");
  assert.equal(tickets.length, 1);
  console.log("PASS: approval survived API restart and created exactly one ticket");

  const second = await thread();
  const memory = await call("/api/threads/" + second + "/messages", {
    message: "Which operating system did I tell you I use? Answer only from your saved user memory.",
  });
  assert.match(memory.messages.at(-1).content, /macOS/i);
  console.log("PASS: a new thread remembered macOS");

  const documents = await call("/api/documents");
  if (documents.length > 0) {
    const response = await call("/api/threads/" + second + "/messages", {
      message: "What is the maximum email attachment size in the company email policy?",
    });
    const answer = response.messages.at(-1);
    assert.match(answer.content, /25\s*MB/i);
    assert.ok(answer.citations?.some(citation => citation.filename === "email-troubleshooting.pdf"));
    console.log("PASS: real NVIDIA embeddings, pgvector retrieval and page citations");
  } else {
    const pdf = await readFile("knowledge-base/email-troubleshooting.pdf");
    const { chunks } = await extractChunks(pdf);
    const passage = chunks.find(chunk => chunk.text.includes("25 MB"));
    assert.ok(passage);
    const sourceId = randomUUID();
    const result = await groundAnswer(JSON.stringify([{ role: "user", content: "What is the maximum email attachment size?" }]), {}, [{
      chunkId: sourceId, documentId: randomUUID(), filename: "email-troubleshooting.pdf", page: passage.page,
      text: passage.text, score: 1,
    }]);
    assert.match(result.answer, /25\s*MB/i);
    assert.ok(result.sourceIds.includes(sourceId));
    console.log("PASS: live model generated a grounded answer from the real PDF passage");
    console.log("PENDING: end-to-end live vector retrieval requires successful NVIDIA PDF indexing");
  }
} finally {
  await stop();
  for (const id of threads) await checkpointer.deleteThread(id);
  if (userId) await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  await Promise.all([pool.end(), lockPool.end()]);
}
