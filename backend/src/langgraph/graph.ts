import { randomUUID } from "node:crypto";
import { END, START, StateGraph, interrupt, type BaseCheckpointSaver } from "@langchain/langgraph";
import { groundAnswer, respondConversation, routeConversation } from "../langchain/chains.js";
import { explicitFacts } from "../memory/profile.js";
import { retrieve } from "../rag/retriever.js";
import { mergeMemory, readMemory } from "../repositories/user.repository.js";
import { createTicketTool, lookupTicketTool } from "../tools/ticket.tools.js";
import { GraphState, formatHistory, type Citation, type HelpdeskState } from "./state.js";

const dependencies = {
  readMemory, mergeMemory, routeConversation, respondConversation, groundAnswer, retrieve,
  async createTicket(state: HelpdeskState) {
    const draft = state.draft!;
    const result = await createTicketTool(state.userId, state.threadId, draft.requestId)
      .invoke({ title: draft.title, description: draft.description });
    return String(result);
  },
  async lookupTicket(state: HelpdeskState) {
    return String(await lookupTicketTool(state.userId).invoke({ ticketId: state.decision!.ticketId }));
  },
};

function reply(content: string, citations: Citation[] = []) {
  return { messages: [{ id: randomUUID(), role: "assistant" as const, content, citations }], draft: null };
}

export function buildGraph(checkpointer: BaseCheckpointSaver, deps = dependencies) {
  return new StateGraph(GraphState)
    .addNode("loadMemory", async (state) => ({
      profile: await deps.readMemory(state.userId),
      sources: [], draft: null, approved: false, decision: null,
    }))
    .addNode("route", async state => {
      const decision = await deps.routeConversation(formatHistory(state), state.profile);
      const latest = state.messages.at(-1)?.content ?? "";
      const requestsSource = /\b(?:according to|based on|from|in|within|search|consult)\b[^.!?\n]{0,120}\b(?:documents?|pdfs?|manuals?|guides?|polic(?:y|ies)|knowledge base|quick reference)\b/i.test(latest)
        || /\b(?:uploaded|attached)\s+(?:pdfs?|documents?|guides?|manuals?)\b/i.test(latest);
      if (requestsSource && (decision.intent === "respond" || decision.intent === "clarify")) {
        return { decision: { ...decision, intent: "retrieve" as const, searchQuery: decision.searchQuery.trim() || latest } };
      }
      return { decision };
    })
    .addNode("saveMemory", async state => {
      const facts = explicitFacts(state.decision!.memory);
      await deps.mergeMemory(state.userId, facts);
      return { profile: { ...state.profile, ...facts } };
    })
    .addNode("retrieve", async state => ({
      sources: await deps.retrieve(state.userId, state.decision!.searchQuery || state.messages.at(-1)!.content),
    }))
    .addNode("answer", async state => {
      const fallback = "I couldn't find sufficient guidance in the available IT documentation. Can you share more details, or would you like me to prepare a support ticket?";
      if (!state.sources.length) return reply(fallback);
      const result = await deps.groundAnswer(formatHistory(state), state.profile, state.sources);
      const citations = [...new Set(result.sourceIds)].flatMap(id => {
        const source = state.sources.find(item => item.chunkId === id);
        return source ? [{ chunkId: id, documentId: source.documentId, filename: source.filename, page: source.page }] : [];
      });
      if (!citations.length || citations.length !== new Set(result.sourceIds).size) {
        return reply(fallback);
      }
      return reply(result.answer, citations);
    })
    .addNode("respond", async state => reply(await deps.respondConversation(formatHistory(state), state.profile, state.decision!) || "How can I help you with your IT issue?"))
    .addNode("prepareTicket", state => {
      const decision = state.decision!;
      return {
        draft: {
          requestId: randomUUID(),
          title: decision.title.trim() || "IT support request",
          description: decision.description.trim() || "The user requested assistance with an IT issue.",
        },
      };
    })
    .addNode("approval", state => ({
      approved: interrupt({
        type: "ticket_approval",
        prompt: "Approve creating this support ticket?",
        draft: state.draft,
      }) === true,
    }))
    .addNode("createTicket", async state => reply(await deps.createTicket(state)))
    .addNode("declineTicket", () => reply("Ticket creation was cancelled. How else can I help?"))
    .addNode("lookupTicket", async state => reply(await deps.lookupTicket(state)))
    .addEdge(START, "loadMemory")
    .addEdge("loadMemory", "route")
    .addEdge("route", "saveMemory")
    .addConditionalEdges("saveMemory", state => state.decision!.intent, {
      retrieve: "retrieve",
      clarify: "respond",
      respond: "respond",
      ticket: "prepareTicket",
      lookup: "lookupTicket",
    })
    .addEdge("retrieve", "answer")
    .addEdge("answer", END)
    .addEdge("respond", END)
    .addEdge("prepareTicket", "approval")
    .addConditionalEdges("approval", state => state.approved ? "createTicket" : "declineTicket")
    .addEdge("createTicket", END)
    .addEdge("declineTicket", END)
    .addEdge("lookupTicket", END)
    .compile({ checkpointer });
}
