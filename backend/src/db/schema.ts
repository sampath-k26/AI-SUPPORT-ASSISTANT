import { index, integer, jsonb, pgTable, text, timestamp, unique, uuid, vector, customType } from "drizzle-orm/pg-core";
import { EMBEDDING_DIMENSIONS } from "../config/env.js";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type UserMemory = {
  operatingSystem?: string;
  device?: string;
  preferredName?: string;
};

export const userMemory = pgTable("user_memory", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  facts: jsonb("facts").$type<UserMemory>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const threads = pgTable("threads", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [index("threads_user_idx").on(table.userId)]);

export const tickets = pgTable("tickets", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: uuid("thread_id").notNull().references(() => threads.id, { onDelete: "cascade" }),
  requestId: uuid("request_id").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  status: text("status", { enum: ["open"] }).notNull().default("open"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [index("tickets_user_idx").on(table.userId)]);

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey(),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "cascade" }),
  scope: text("scope").notNull(),
  filename: text("filename").notNull(),
  sha256: text("sha256").notNull(),
  embeddingModel: text("embedding_model").notNull(),
  pageCount: integer("page_count").notNull(),
  pdf: bytea("pdf").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [unique("documents_content_unique").on(table.scope, table.sha256, table.embeddingModel)]);

export const chunks = pgTable("document_chunks", {
  id: uuid("id").primaryKey(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  page: integer("page").notNull(),
  position: integer("position").notNull(),
  text: text("text").notNull(),
  embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
}, table => [index("chunks_document_idx").on(table.documentId)]);
