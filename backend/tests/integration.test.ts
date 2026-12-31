import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

const enabled = process.env.RUN_DB_TESTS === "1";
const vector = [1, ...Array<number>(1119).fill(0)];

async function bind(server: Server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
}

describe.runIf(enabled)("HTTP API, PostgreSQL, LangChain and LangGraph integration", () => {
  let apiServer: Server;
  let providerServer: Server;
  let base: string;
  let dbClient: typeof import("../src/db/client.js");
  let saver: typeof import("../src/db/migrate.js").checkpointer;
  const userIds: string[] = [];
  const threadIds: string[] = [];

  beforeAll(async () => {
    providerServer = createServer(async (req, res) => {
      const buffers: Buffer[] = [];
      for await (const chunk of req) buffers.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(buffers).toString());
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/v1/embeddings") {
        expect(["passage", "query"]).toContain(body.input_type);
        expect(body.dimensions).toBe(1120);
        res.end(JSON.stringify({
          data: body.input.map((_item: string, index: number) => ({ index, embedding: vector })),
        }));
        return;
      }
      const name = body.tools?.[0]?.function?.name;
      const content = body.messages.at(-1).content as string;
      let args: Record<string, unknown>;
      if (name === "route_helpdesk") {
        const history = JSON.parse(content.split("Conversation (JSON): ")[1]!.split("\nSaved profile")[0]!);
        const latest = history.at(-1).content as string;
        const profile = JSON.parse(content.split("Saved profile (JSON): ")[1]!);
        args = {
          intent: latest.includes("create a ticket") ? "ticket" : latest.includes("remember") ? "respond" : "retrieve",
          searchQuery: "VPN profile", reply: "You use " + (profile.operatingSystem ?? "unknown") + ".",
          title: "VPN unavailable", description: "VPN times out.",
          memory: { operatingSystem: latest.includes("macOS") ? "macOS" : null, device: null, preferredName: null },
        };
      } else {
        const text = content.includes("Retrieved passages (JSON): ")
          ? "Use Northstar-Remote [1]."
          : "You use " + JSON.parse(content.split("Saved profile (JSON): ")[1]!.split("\nRouting guidance")[0]!).operatingSystem + ".";
        res.end(JSON.stringify({
          id: "test-" + randomUUID(), object: "chat.completion", created: 1, model: body.model,
          choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: text } }],
          usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
        }));
        return;
      }
      res.end(JSON.stringify({
        id: "test-" + randomUUID(), object: "chat.completion", created: 1, model: body.model,
        choices: [{
          index: 0, finish_reason: "tool_calls",
          message: { role: "assistant", content: null, tool_calls: [{
            type: "function", id: randomUUID(), function: { name, arguments: JSON.stringify(args) },
          }] },
        }],
        usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
      }));
    });
    const providerUrl = await bind(providerServer);
    vi.stubEnv("EMBEDDING_PROVIDER", "nvidia");
    vi.stubEnv("NVIDIA_API_KEY", "integration-test-only");
    vi.stubEnv("NVIDIA_CHAT_API_KEY", "integration-test-only");
    vi.stubEnv("NVIDIA_EMBEDDING_API_KEY", "integration-test-only");
    vi.stubEnv("NVIDIA_BASE_URL", providerUrl + "/v1");
    dbClient = await import("../src/db/client.js");
    const { migrate, checkpointer } = await import("../src/db/migrate.js");
    saver = checkpointer;
    await migrate();
    const { app } = await import("../src/app.js");
    apiServer = createServer(app);
    base = await bind(apiServer);
  }, 20000);

  afterAll(async () => {
    if (saver) for (const id of threadIds) await saver.deleteThread(id);
    if (dbClient) {
      for (const id of userIds) await dbClient.pool.query("DELETE FROM users WHERE id = $1", [id]);
      await Promise.all([dbClient.pool.end(), dbClient.lockPool.end()]);
    }
    for (const server of [apiServer, providerServer]) {
      if (server?.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    }
    vi.unstubAllEnvs();
  });

  async function call(path: string, token?: string, data?: unknown) {
    const headers: Record<string, string> = {};
    if (token) headers.authorization = "Bearer " + token;
    if (data && !(data instanceof FormData)) headers["content-type"] = "application/json";
    const response = await fetch(base + path, {
      method: data === undefined ? "GET" : "POST",
      headers,
      body: data instanceof FormData ? data : data === undefined ? undefined : JSON.stringify(data),
    });
    return { status: response.status, body: await response.json() };
  }

  async function newUser() {
    const result = await call("/api/sessions", undefined, {});
    expect(result.status).toBe(201);
    userIds.push(result.body.userId);
    return result.body.token as string;
  }

  async function newThread(token: string) {
    const result = await call("/api/threads", token, {});
    expect(result.status).toBe(201);
    threadIds.push(result.body.id);
    return result.body.id as string;
  }

  it("indexes PDF, retrieves scoped citations, persists memory and approves tickets exactly once", async () => {
    const token = await newUser();
    const other = await newUser();
    const firstThread = await newThread(token);
    const pdf = await readFile("knowledge-base/vpn-troubleshooting.pdf");
    const upload = () => {
      const form = new FormData();
      form.append("file", new Blob([pdf], { type: "application/pdf" }), "private-vpn.pdf");
      return form;
    };
    const document = await call("/api/documents", token, upload());
    expect(document.status).toBe(201);
    const duplicate = await call("/api/documents", token, upload());
    expect(duplicate.body.id).toBe(document.body.id);
    expect((await call("/api/documents/" + document.body.id, other)).status).toBe(404);
    const pdfResponse = await fetch(base + "/api/documents/" + document.body.id, {
      headers: { authorization: "Bearer " + token },
    });
    expect(pdfResponse.status).toBe(200);
    expect(Buffer.from(await pdfResponse.arrayBuffer())).toEqual(pdf);
    expect((await call("/api/threads/" + firstThread, other)).status).toBe(404);

    const requestId = randomUUID();
    const result = await call("/api/threads/" + firstThread + "/messages", token, {
      requestId, message: "I use macOS. How do I connect to VPN?",
    });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body.messages.at(-1).citations[0]).toMatchObject({ documentId: document.body.id });
    const replay = await call("/api/threads/" + firstThread + "/messages", token, {
      requestId, message: "I use macOS. How do I connect to VPN?",
    });
    expect(replay.body.messages).toHaveLength(2);
    expect((await call("/api/memory", token)).body).toEqual({ operatingSystem: "macOS" });
    expect((await call("/api/memory", other)).body).toEqual({});

    const secondThread = await newThread(token);
    const remembered = await call("/api/threads/" + secondThread + "/messages", token, { message: "Do you remember my OS?" });
    expect(remembered.body.messages.at(-1).content).toBe("You use macOS.");

    const pending = await call("/api/threads/" + firstThread + "/messages", token, { message: "Please create a ticket" });
    expect(pending.status, JSON.stringify(pending.body)).toBe(200);
    expect(pending.body.pendingApproval.title).toBe("VPN unavailable");
    expect((await call("/api/tickets", token)).body).toEqual([]);
    const draftId = pending.body.pendingApproval.requestId;
    expect((await call("/api/threads/" + firstThread + "/approval", other, { draftId, approved: true })).status).toBe(404);
    const approval = await call("/api/threads/" + firstThread + "/approval", token, { draftId, approved: true });
    expect(approval.status, JSON.stringify(approval.body)).toBe(200);
    expect(approval.body.pendingApproval).toBeNull();
    expect((await call("/api/tickets", token)).body).toHaveLength(1);
    expect((await call("/api/tickets", other)).body).toEqual([]);
    expect((await call("/api/threads/" + firstThread + "/approval", token, { draftId, approved: true })).status).toBe(409);
    expect((await call("/api/tickets", token)).body).toHaveLength(1);
  }, 30000);
});
