import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { pool } from "./db/client.js";
import { errorHandler } from "./middleware/errors.js";
import { getNvidiaKey } from "./langchain/model.js";
import { hasEmbeddingKey } from "./langchain/embeddings.js";
import apiRoutes from "./routes/api.routes.js";

export const app = express();

app.disable("x-powered-by");
app.use(cors({ origin: env.FRONTEND_ORIGIN }));
app.use(express.json({ limit: "100kb" }));
app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", aiConfigured: Boolean(getNvidiaKey("chat")) && hasEmbeddingKey(), maxPdfBytes: env.PDF_UPLOAD_MAX_BYTES });
});
app.use("/api", apiRoutes);
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
app.use(errorHandler);

export default app;
