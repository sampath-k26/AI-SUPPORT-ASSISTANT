import "dotenv/config";
import { z } from "zod";

export const env = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default("postgresql://helpdesk:helpdesk_local@127.0.0.1:55432/helpdesk"),
  DATABASE_DIRECT_URL: z.preprocess(value => value === "" ? undefined : value, z.string().min(1).optional()),
  DATABASE_URL_UNPOOLED: z.preprocess(value => value === "" ? undefined : value, z.string().min(1).optional()),
  PDF_UPLOAD_MAX_BYTES: z.coerce.number().int().positive().max(10 * 1024 * 1024)
    .default(process.env.VERCEL ? 4 * 1024 * 1024 : 10 * 1024 * 1024),
  NVIDIA_API_KEY: z.string().optional(),
  NVIDIA_CHAT_API_KEY: z.string().optional(),
  NVIDIA_EMBEDDING_API_KEY: z.string().optional(),
  NVIDIA_BASE_URL: z.url().default("https://integrate.api.nvidia.com/v1"),
  NVIDIA_CHAT_MODEL: z.string().min(1).default("nvidia/nemotron-3.5-lightning-30b-a3b"),
  NVIDIA_EMBEDDING_MODEL: z.string().min(1).default("nvidia/nemotron-3.5-embed-1b"),
  EMBEDDING_PROVIDER: z.enum(["nvidia", "gemini"]).default("nvidia"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_EMBEDDING_MODEL: z.enum(["gemini-embedding-2", "gemini-embedding-001"]).default("gemini-embedding-2"),
  FRONTEND_ORIGIN: z.string().default("http://localhost:5173"),
}).parse(process.env);

export const EMBEDDING_DIMENSIONS = 1120;

export const ACTIVE_EMBEDDING_MODEL = env.EMBEDDING_PROVIDER === "gemini"
  ? env.GEMINI_EMBEDDING_MODEL
  : env.NVIDIA_EMBEDDING_MODEL;
