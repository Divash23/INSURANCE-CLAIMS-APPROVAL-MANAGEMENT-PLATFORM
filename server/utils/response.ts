import type { Response } from "express";
import type { Pagination } from "../../shared/types";

export function ok<T>(res: Response, data: T, message?: string, status = 200): Response {
  return res.status(status).json({ success: true, data, ...(message ? { message } : {}) });
}

export function created<T>(res: Response, data: T, message?: string): Response {
  return ok(res, data, message, 201);
}

export function paginated<T>(res: Response, data: T[], pagination: Pagination): Response {
  return res.status(200).json({ success: true, data, pagination });
}
