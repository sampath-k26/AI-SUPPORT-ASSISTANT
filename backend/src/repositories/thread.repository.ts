import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db, lockPool } from "../db/client.js";
import { threads } from "../db/schema.js";
import { HttpError } from "../middleware/errors.js";

export async function createThread(userId: string, title: string) {
  const [thread] = await db.insert(threads).values({ id: randomUUID(), userId, title }).returning();
  return thread!;
}

export function listThreads(userId: string) {
  return db.select().from(threads).where(eq(threads.userId, userId)).orderBy(desc(threads.updatedAt));
}

export async function requireThread(userId: string, threadId: string) {
  const [thread] = await db.select().from(threads)
    .where(and(eq(threads.id, threadId), eq(threads.userId, userId)));
  if (!thread) throw new HttpError(404, "Conversation not found");
  return thread;
}

export async function touchThread(threadId: string) {
  await db.update(threads).set({ updatedAt: new Date() }).where(eq(threads.id, threadId));
}

export async function withThreadLock<T>(threadId: string, action: () => Promise<T>): Promise<T> {
  const client = await lockPool.connect();
  let locked = false;
  try {
    const result = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked", [threadId],
    );
    locked = result.rows[0]?.locked === true;
    if (!locked) throw new HttpError(409, "Conversation already has a request in progress");
    return await action();
  } finally {
    try {
      if (locked) await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [threadId]);
    } finally {
      client.release();
    }
  }
}
