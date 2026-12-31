import type { RequestHandler } from "express";
import { findUser } from "../repositories/user.repository.js";
import { HttpError } from "./errors.js";

export const authenticate: RequestHandler = async (req, res, next) => {
  const authorization = req.headers.authorization;
  const token = authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) throw new HttpError(401, "A valid session token is required");
  const user = await findUser(token);
  if (!user) throw new HttpError(401, "Invalid session token");
  res.locals.userId = user.id;
  next();
};
