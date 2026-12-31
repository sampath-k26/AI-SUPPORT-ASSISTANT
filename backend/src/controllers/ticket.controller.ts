import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../middleware/errors.js";
import { findTicket, listTickets } from "../repositories/ticket.repository.js";

export const listTicketsHandler: RequestHandler = async (_req, res) => {
  res.json(await listTickets(res.locals.userId));
};

export const getTicketHandler: RequestHandler = async (req, res) => {
  const { ticketId } = z.object({ ticketId: z.uuid() }).parse(req.params);
  const ticket = await findTicket(res.locals.userId, ticketId);
  if (!ticket) throw new HttpError(404, "Ticket not found");
  res.json(ticket);
};
