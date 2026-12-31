import { randomUUID } from "node:crypto";
import { Command, MemorySaver } from "@langchain/langgraph";
import { describe, expect, it, vi } from "vitest";
import { buildGraph } from "../src/langgraph/graph.js";
import type { Decision } from "../src/langchain/chains.js";
import type { UserMemory } from "../src/db/schema.js";

const emptyMemory = { operatingSystem: null, device: null, preferredName: null };
const baseDecision: Decision = {
  intent: "respond", reply: "Hello", searchQuery: "", title: "", description: "", ticketId: "",
  memory: emptyMemory,
};

function fixture() {
  let memory: UserMemory = {};
  const source = {
    chunkId: randomUUID(), documentId: randomUUID(), filename: "vpn.pdf", page: 2,
    text: "Use the Northstar-Remote profile.", score: 0.9,
  };
  const deps = {
    readMemory: vi.fn(async () => memory),
    mergeMemory: vi.fn(async (_userId: string, facts: UserMemory) => { memory = { ...memory, ...facts }; }),
    routeConversation: vi.fn(async (): Promise<Decision> => baseDecision),
    respondConversation: vi.fn(async (_history: string, _profile: UserMemory, decision: Decision) => decision.reply),
    retrieve: vi.fn(async () => [source]),
    groundAnswer: vi.fn(async () => ({ answer: "Use Northstar-Remote [1].", sourceIds: [source.chunkId] })),
    createTicket: vi.fn(async () => "Ticket created."),
    lookupTicket: vi.fn(async () => "A ticket was found."),
  };
  const saver = new MemorySaver();
  const graph = buildGraph(saver, deps);
  const userId = randomUUID();
  const threadId = randomUUID();
  const config = { configurable: { thread_id: threadId } };
  const input = (message: string, otherThread = threadId) => {
    const requestId = randomUUID();
    return { userId, threadId: otherThread, requestId, messages: [{ id: requestId, role: "user" as const, content: message }] };
  };
  return { graph, saver, deps, source, config, input };
}

describe("helpdesk graph", () => {
  it("retrieves passages and returns only validated page citations", async () => {
    const { graph, deps, source, config, input } = fixture();
    deps.routeConversation.mockResolvedValue({ ...baseDecision, intent: "retrieve", searchQuery: "VPN profile" });
    const result = await graph.invoke(input("How do I connect?"), config);
    expect(deps.retrieve).toHaveBeenCalledWith(expect.any(String), "VPN profile");
    expect(result.messages.at(-1)?.citations).toEqual([{
      chunkId: source.chunkId, documentId: source.documentId, filename: source.filename, page: 2,
    }]);
    deps.groundAnswer.mockResolvedValue({ answer: "Unsourced procedure", sourceIds: [randomUUID()] });
    const fallback = await graph.invoke(input("What next?"), config);
    expect(fallback.messages.at(-1)?.content).toContain("couldn't find sufficient guidance");
  });

  it("retrieves a named document even if the model misroutes the question", async () => {
    const { graph, deps, source, config, input } = fixture();
    deps.routeConversation.mockResolvedValue({ ...baseDecision, intent: "respond", reply: "I do not know" });
    const query = "According to the printer quick reference, what is the booking code?";
    const result = await graph.invoke(input(query), config);
    expect(deps.retrieve).toHaveBeenCalledWith(expect.any(String), query);
    expect(deps.respondConversation).not.toHaveBeenCalled();
    expect(result.messages.at(-1)?.citations?.[0]?.chunkId).toBe(source.chunkId);
  });

  it("persists thread messages and loads memory for a different thread", async () => {
    const { graph, deps, config, input } = fixture();
    deps.routeConversation.mockResolvedValueOnce({
      ...baseDecision, memory: { ...emptyMemory, operatingSystem: "macOS" },
    });
    await graph.invoke(input("I use macOS"), config);
    const resumed = await graph.invoke(input("Hello again"), config);
    expect(resumed.messages).toHaveLength(4);
    const otherThread = randomUUID();
    await graph.invoke(input("Hello", otherThread), { configurable: { thread_id: otherThread } });
    expect(deps.routeConversation).toHaveBeenLastCalledWith(expect.any(String), { operatingSystem: "macOS" });
  });

  it("pauses for approval and resumes from a newly compiled graph", async () => {
    const { graph, saver, deps, config, input } = fixture();
    deps.routeConversation.mockResolvedValue({ ...baseDecision, intent: "ticket", title: "VPN unavailable", description: "Connection times out." });
    const paused = await graph.invoke(input("Please create a ticket"), config);
    expect(paused.__interrupt__?.[0]?.value).toMatchObject({ type: "ticket_approval" });
    expect(deps.createTicket).not.toHaveBeenCalled();
    const reloaded = buildGraph(saver, deps);
    const result = await reloaded.invoke(new Command({ resume: true }), config);
    expect(deps.createTicket).toHaveBeenCalledTimes(1);
    expect(result.messages.at(-1)?.content).toBe("Ticket created.");
  });

  it("never creates a declined ticket", async () => {
    const { graph, deps, config, input } = fixture();
    deps.routeConversation.mockResolvedValue({ ...baseDecision, intent: "ticket", title: "VPN", description: "Not working" });
    await graph.invoke(input("Request support"), config);
    const result = await graph.invoke(new Command({ resume: false }), config);
    expect(deps.createTicket).not.toHaveBeenCalled();
    expect(result.messages.at(-1)?.content).toContain("cancelled");
  });

  it("can clarify or look up tickets without vector search", async () => {
    const { graph, deps, config, input } = fixture();
    deps.routeConversation.mockResolvedValueOnce({ ...baseDecision, intent: "clarify", reply: "Which operating system?" });
    const first = await graph.invoke(input("It does not work"), config);
    expect(first.messages.at(-1)?.content).toBe("Which operating system?");
    deps.routeConversation.mockResolvedValueOnce({ ...baseDecision, intent: "lookup" });
    await graph.invoke(input("Check my tickets"), config);
    expect(deps.lookupTicket).toHaveBeenCalledOnce();
    expect(deps.retrieve).not.toHaveBeenCalled();
  });
});
