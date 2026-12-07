import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import multer from "multer";
import { env } from "../config/env";
import { HttpError } from "../utils/http-error";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ success: false, message: "Endpoint not found" });
}

// Express recognises error handlers by their 4-argument signature.
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, message: err.message, ...(err.errors ? { errors: err.errors } : {}) });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE" ? `File exceeds the ${env.maxUploadMb} MB limit` : err.message;
    return res.status(400).json({ success: false, message });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ success: false, message: `Invalid ${err.path}` });
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ success: false, message: "Validation failed", errors: Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message])) });
  }
  if (err instanceof mongoose.Error.VersionError) {
    return res.status(409).json({ success: false, message: "This record was changed by someone else. Refresh and try again." });
  }
  if ((err as { code?: number }).code === 11000) {
    return res.status(409).json({ success: false, message: "A record with the same unique value already exists" });
  }
  if ((err as { type?: string }).type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Malformed JSON body" });
  }
  console.error(`[API] [${req.method} ${req.originalUrl}] Error:`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
}
