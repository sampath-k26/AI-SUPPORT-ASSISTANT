import type { RequestHandler } from "express";
import { basename } from "node:path";
import { z } from "zod";
import { HttpError } from "../middleware/errors.js";
import { ingestPdf } from "../rag/ingest.js";
import { findDocument, listDocuments } from "../repositories/document.repository.js";

export const listDocumentsHandler: RequestHandler = async (_req, res) => {
  res.json(await listDocuments(res.locals.userId));
};

export const uploadDocumentHandler: RequestHandler = async (req, res) => {
  if (!req.file) throw new HttpError(400, "Upload a PDF in the file field");
  const filename = basename(req.file.originalname).slice(0, 200);
  res.status(201).json(await ingestPdf(filename, req.file.buffer, res.locals.userId));
};

export const getDocumentHandler: RequestHandler = async (req, res) => {
  const { documentId } = z.object({ documentId: z.uuid() }).parse(req.params);
  const document = await findDocument(res.locals.userId, documentId);
  if (!document) throw new HttpError(404, "Document not found");
  res.type("application/pdf").setHeader("Content-Disposition", "inline");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(document.pdf);
};
