import type { Request, Response } from "express";
import { Types } from "mongoose";
import type { z } from "zod";
import { authUser } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { AuditLog } from "../models/audit-log.model";
import { buildPagination, escapeRegex } from "../utils/pagination";
import { paginated } from "../utils/response";
import type { auditQuery } from "../validations/insight.validation";

export async function listAuditLogs(req: Request, res: Response) {
  const user = authUser(req);
  const q = query<z.infer<typeof auditQuery>>(req);
  const filter: Record<string, unknown> = {};
  if (user.role === "super_admin") {
    if (q.organizationId) filter.organizationId = new Types.ObjectId(q.organizationId);
  } else {
    filter.organizationId = new Types.ObjectId(user.organizationId!);
  }
  if (q.entityType) filter.entityType = q.entityType;
  if (q.action) filter.action = q.action;
  if (q.claimId) filter.claimId = new Types.ObjectId(q.claimId);
  if (q.search) filter.summary = new RegExp(escapeRegex(q.search), "i");
  const [rows, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: q.sortOrder === "asc" ? 1 : -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return paginated(res, rows, buildPagination(q.page, q.limit, total));
}
