import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { createTicket, findTicket, listTickets } from "../repositories/ticket.repository.js";

export function createTicketTool(userId: string, threadId: string, requestId: string) {
  return tool(async ({ title, description }) => {
    const ticket = await createTicket({ userId, threadId, requestId, title, description });
    return "Support ticket " + ticket.id + " has been created (status: " + ticket.status + ").";
  }, {
    name: "create_support_ticket",
    description: "Create the previously approved support ticket.",
    schema: z.object({
      title: z.string().trim().min(1).max(150),
      description: z.string().trim().min(1).max(3000),
    }),
  });
}

export function lookupTicketTool(userId: string) {
  return tool(async ({ ticketId }) => {
    if (ticketId) {
      if (!z.uuid().safeParse(ticketId).success) return "Please provide the full ticket ID.";
      const ticket = await findTicket(userId, ticketId);
      return ticket
        ? "Ticket " + ticket.id + " — " + ticket.title + " (" + ticket.status + ")."
        : "That ticket could not be found.";
    }
    const tickets = (await listTickets(userId)).slice(0, 5);
    return tickets.length
      ? tickets.map(ticket => ticket.id + " — " + ticket.title + " (" + ticket.status + ")").join("\n")
      : "You do not have any support tickets yet.";
  }, {
    name: "lookup_support_ticket",
    description: "Find a ticket owned by the current user, or list their recent tickets.",
    schema: z.object({ ticketId: z.string() }),
  });
}
