import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import multer from "multer";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request", details: error.issues });
    return;
  }
  if (error instanceof multer.MulterError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    res.status(400).json({ error: "Invalid JSON" });
    return;
  }
  if (typeof error === "object" && error !== null && "status" in error && error.status === 429) {
    res.status(429).json({ error: "AI provider rate limit reached. Try again shortly." });
    return;
  }
  console.error("Request failed:", error instanceof Error ? error.name : "Unknown error");
  res.status(500).json({ error: "Internal server error" });
};
