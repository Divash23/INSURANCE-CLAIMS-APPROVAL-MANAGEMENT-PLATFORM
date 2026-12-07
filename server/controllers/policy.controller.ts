import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { nextSequence } from "../models/counter.model";
import { Policy } from "../models/policy.model";
import { Product } from "../models/product.model";
import { User } from "../models/user.model";
import { recordAudit } from "../services/audit.service";
import { notifyUsers } from "../services/notification.service";
import { badRequest, notFound } from "../utils/http-error";
import { buildPagination, pageParams } from "../utils/pagination";
import { created, paginated } from "../utils/response";
import type { issuePolicyBody, pageQuerySchema } from "../validations/policy.validation";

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

/** Org admin issues a policy to one of the organization's customers, so they can file claims against it. */
export async function issuePolicy(req: Request, res: Response) {
  const actor = authUser(req);
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof issuePolicyBody>;

  const [customer, product] = await Promise.all([
    User.findOne({ _id: body.customerId, organizationId, role: "customer", isActive: true }).select("name email").lean(),
    Product.findOne({ _id: body.productId, organizationId }).select("name code coverageLimit isActive").lean(),
  ]);
  if (!customer) throw notFound("Customer");
  if (!product) throw notFound("Product");
  if (!product.isActive) throw badRequest("This product is not active");
  if (body.sumInsured > product.coverageLimit) throw badRequest("Sum insured cannot be more than the product's coverage limit");
  const endDate = new Date(`${body.endDate}T23:59:59.999Z`);
  if (endDate < new Date()) throw badRequest("End date is in the past");

  const startDate = new Date(`${body.startDate}T00:00:00.000Z`);
  const seq = await nextSequence(`policy:${organizationId}`);
  const policyNumber = `POL-${product.code}-${startDate.getUTCFullYear()}-${String(seq).padStart(5, "0")}`;

  const policy = await Policy.create({ organizationId, customerId: customer._id, productId: product._id, policyNumber, sumInsured: body.sumInsured, startDate, endDate, status: "active" });

  await recordAudit({ organizationId, actor, entityType: "policy", entityId: policy._id, action: "policy.issued", summary: `Policy ${policyNumber} (${product.name}) issued to ${customer.email}` });
  await notifyUsers([customer._id], {
    organizationId,
    type: "policy_issued",
    title: "New policy issued",
    message: `${product.name} policy ${policyNumber} is active. You can now file claims against it.`,
  });

  const saved = await Policy.findById(policy._id).populate("productId", "name code type coverageLimit isActive").populate("customerId", "name email").lean();
  return created(res, saved, "Policy issued");
}
