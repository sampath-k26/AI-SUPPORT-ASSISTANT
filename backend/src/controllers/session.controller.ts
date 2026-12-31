import type { RequestHandler } from "express";
import { createUser, readMemory } from "../repositories/user.repository.js";

export const createSession: RequestHandler = async (_req, res) => {
  res.status(201).json(await createUser());
};

export const getMemory: RequestHandler = async (_req, res) => {
  res.json(await readMemory(res.locals.userId));
};
