import { z } from "zod";
import type { UserMemory } from "../db/schema.js";

export const memorySchema = z.object({
  operatingSystem: z.string().trim().max(60).nullable().default(null),
  device: z.string().trim().max(100).nullable().default(null),
  preferredName: z.string().trim().max(80).nullable().default(null),
});

export function explicitFacts(input: z.infer<typeof memorySchema>): UserMemory {
  const facts: UserMemory = {};
  if (input.operatingSystem) facts.operatingSystem = input.operatingSystem;
  if (input.device) facts.device = input.device;
  if (input.preferredName) facts.preferredName = input.preferredName;
  return facts;
}
