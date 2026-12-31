import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { env } from "../config/env.js";
import * as schema from "./schema.js";

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: process.env.VERCEL ? 4 : 10,
  connectionTimeoutMillis: 15000,
  ...(process.env.VERCEL ? { idleTimeoutMillis: 5000 } : {}),
});
export const lockPool = new pg.Pool({
  connectionString: env.DATABASE_DIRECT_URL ?? env.DATABASE_URL,
  max: process.env.VERCEL ? 2 : 4,
  connectionTimeoutMillis: 15000,
  ...(process.env.VERCEL ? { idleTimeoutMillis: 5000 } : {}),
});
export const db = drizzle(pool, { schema });
