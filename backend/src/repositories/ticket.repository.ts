import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { tickets } from "../db/schema.js";

export async function createTicket(input: {
  userId: string; threadId: string; requestId: string; title: string; description: string;
}) {
  const [created] = await db.insert(tickets).values({ id: randomUUID(), ...input })
    .onConflictDoNothing({ target: tickets.requestId }).returning();
  if (created) return created;
  const [existing] = await db.select().from(tickets).where(and(
    eq(tickets.requestId, input.requestId), eq(tickets.userId, input.userId),
    eq(tickets.threadId, input.threadId),
  ));
  if (!existing) throw new Error("Ticket request identifier is already in use");
  return existing;
}

export function listTickets(userId: string) {
  return db.select().from(tickets).where(eq(tickets.userId, userId)).orderBy(desc(tickets.createdAt));
}

export async function findTicket(userId: string, id: string) {
  const [ticket] = await db.select().from(tickets).where(and(eq(tickets.userId, userId), eq(tickets.id, id)));
  return ticket;
}
