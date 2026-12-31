import { Router } from "express";
import multer from "multer";
import { env } from "../config/env.js";
import { authenticate } from "../middleware/auth.js";
import { createSession, getMemory } from "../controllers/session.controller.js";
import {
  approveHandler, createThreadHandler, getThreadHandler, listThreadsHandler,
  retryHandler, sendMessageHandler,
} from "../controllers/chat.controller.js";
import { getTicketHandler, listTicketsHandler } from "../controllers/ticket.controller.js";
import { getDocumentHandler, listDocumentsHandler, uploadDocumentHandler } from "../controllers/document.controller.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.PDF_UPLOAD_MAX_BYTES, files: 1 } });

router.post("/sessions", createSession);

router.use(authenticate);
router.get("/memory", getMemory);
router.post("/threads", createThreadHandler);
router.get("/threads", listThreadsHandler);
router.get("/threads/:threadId", getThreadHandler);
router.post("/threads/:threadId/messages", sendMessageHandler);
router.post("/threads/:threadId/approval", approveHandler);
router.post("/threads/:threadId/retry", retryHandler);
router.get("/tickets", listTicketsHandler);
router.get("/tickets/:ticketId", getTicketHandler);
router.get("/documents", listDocumentsHandler);
router.post("/documents", upload.single("file"), uploadDocumentHandler);
router.get("/documents/:documentId", getDocumentHandler);

export default router;
