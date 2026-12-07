import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { Policy } from "../models/policy.model";
import { buildPagination, pageParams } from "../utils/pagination";
import { paginated } from "../utils/response";
import type { pageQuerySchema } from "../validations/policy.validation";

export async function listPolicies(req: Request, res: Response) {
  const user = authUser(req);
  const q = query<z.infer<typeof pageQuerySchema>>(req);
  const filter: Record<string, unknown> = { organizationId: tenantId(req) };
  if (user.role === "customer") filter.customerId = user.id;
  if (q.search) filter.policyNumber = new RegExp(q.search.replace(/[^A-Za-z0-9-]/g, ""), "i");
  const { skip, limit, sort } = pageParams(q, ["policyNumber", "startDate", "endDate", "sumInsured"], "startDate");
  const [rows, total] = await Promise.all([
    Policy.find(filter).sort(sort).skip(skip).limit(limit).populate("productId", "name code type coverageLimit isActive").populate("customerId", "name email").lean(),
    Policy.countDocuments(filter),
  ]);
  return paginated(res, rows, buildPagination(q.page, q.limit, total));
}
