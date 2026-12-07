import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { Product } from "../models/product.model";
import { Rule } from "../models/rule.model";
import { evaluateRules } from "../../shared/rule-engine";
import type { BusinessRuleDefinition, ConditionGroup } from "../../shared/types";
import { diffObjects, recordAudit } from "../services/audit.service";
import { notFound } from "../utils/http-error";
import { buildPagination, escapeRegex, pageParams } from "../utils/pagination";
import { created, ok, paginated } from "../utils/response";
import type { createRuleBody, listRulesQuery, testRulesBody, updateRuleBody } from "../validations/rule.validation";

async function assertProducts(organizationId: unknown, productIds?: string[]) {
  if (!productIds?.length) return;
  const count = await Product.countDocuments({ organizationId, _id: { $in: productIds } });
  if (count !== productIds.length) throw notFound("Product");
}

export async function listRules(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const q = query<z.infer<typeof listRulesQuery>>(req);
  const filter: Record<string, unknown> = { organizationId };
  if (q.search) filter.name = new RegExp(escapeRegex(q.search), "i");
  const { skip, limit, sort } = pageParams({ ...q, sortOrder: q.sortBy ? q.sortOrder : "asc" }, ["name", "order", "updatedAt"], "order");
  const [rows, total] = await Promise.all([Rule.find(filter).sort(sort).skip(skip).limit(limit).populate("productIds", "name code").lean(), Rule.countDocuments(filter)]);
  return paginated(res, rows, buildPagination(q.page, q.limit, total));
}

export async function createRule(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof createRuleBody>;
  await assertProducts(organizationId, body.productIds);
  const rule = await Rule.create({ ...body, organizationId });
  await recordAudit({ organizationId, actor: authUser(req), entityType: "rule", entityId: rule._id, action: "rule.created", summary: `Rule "${rule.name}" created` });
  return created(res, rule, "Rule created");
}

export async function updateRule(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof updateRuleBody>;
  const rule = await Rule.findOne({ _id: req.params.id, organizationId });
  if (!rule) throw notFound("Rule");
  await assertProducts(organizationId, body.productIds);
  const before = { name: rule.name, condition: rule.condition, actions: rule.actions, isActive: rule.isActive, order: rule.order };
  Object.assign(rule, body);
  rule.markModified("condition");
  rule.markModified("actions");
  await rule.save();
  await recordAudit({
    organizationId,
    actor: authUser(req),
    entityType: "rule",
    entityId: rule._id,
    action: "rule.updated",
    summary: `Rule "${rule.name}" updated`,
    changes: diffObjects(before, { name: rule.name, condition: rule.condition, actions: rule.actions, isActive: rule.isActive, order: rule.order }),
  });
  return ok(res, rule, "Rule updated");
}

export async function deleteRule(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const rule = await Rule.findOneAndDelete({ _id: req.params.id, organizationId });
  if (!rule) throw notFound("Rule");
  await recordAudit({ organizationId, actor: authUser(req), entityType: "rule", entityId: rule._id, action: "rule.deleted", summary: `Rule "${rule.name}" deleted` });
  return ok(res, null, "Rule deleted");
}

/** Runs all active rules against sample facts so admins can test before going live. */
export async function testRules(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof testRulesBody>;
  const filter: Record<string, unknown> = { organizationId, isActive: true };
  if (body.productId) filter.$or = [{ productIds: { $size: 0 } }, { productIds: body.productId }];
  const rules = await Rule.find(filter).lean();
  const definitions: BusinessRuleDefinition[] = rules.map((r) => ({ id: String(r._id), name: r.name, condition: r.condition as ConditionGroup, actions: r.actions as BusinessRuleDefinition["actions"], order: r.order, stopProcessing: r.stopProcessing }));
  return ok(res, evaluateRules(definitions, { amount: body.amount, insuranceType: body.insuranceType, productCode: body.productCode, priority: "normal", data: body.data, flags: {} }));
}
