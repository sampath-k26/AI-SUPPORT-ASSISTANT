import { createHash, randomBytes, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { userMemory, users, type UserMemory } from "../db/schema.js";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createUser() {
  const id = randomUUID();
  const token = randomBytes(32).toString("hex");
  await db.insert(users).values({ id, tokenHash: hashToken(token) });
  return { userId: id, token };
}

export async function findUser(token: string) {
  const [user] = await db.select({ id: users.id }).from(users)
    .where(eq(users.tokenHash, hashToken(token)));
  return user;
}

export async function readMemory(userId: string): Promise<UserMemory> {
  const [row] = await db.select({ facts: userMemory.facts }).from(userMemory)
    .where(eq(userMemory.userId, userId));
  return row?.facts ?? {};
}

export async function mergeMemory(userId: string, facts: UserMemory) {
  if (!Object.keys(facts).length) return;
  await db.insert(userMemory).values({ userId, facts }).onConflictDoUpdate({
    target: userMemory.userId,
    set: { facts: sql`${userMemory.facts} || excluded.facts`, updatedAt: new Date() },
  });
}
