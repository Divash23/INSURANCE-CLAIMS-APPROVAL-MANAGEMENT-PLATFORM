import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { Form } from "../models/form.model";
import { Product } from "../models/product.model";
import { Workflow } from "../models/workflow.model";
import { diffObjects, recordAudit } from "../services/audit.service";
import { analyzeWorkflowRefs } from "../services/product.service";
import { conflict, notFound } from "../utils/http-error";
import { buildPagination, escapeRegex, pageParams } from "../utils/pagination";
import { created, ok, paginated } from "../utils/response";
import type { createProductBody, listProductsQuery, updateProductBody } from "../validations/product.validation";

export async function listProducts(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const q = query<z.infer<typeof listProductsQuery>>(req);
  const filter: Record<string, unknown> = { organizationId };
  if (authUser(req).role === "customer") filter.isActive = true;
  else if (q.isActive !== undefined) filter.isActive = q.isActive;
  if (q.type) filter.type = q.type;
  if (q.search) filter.$or = [{ name: new RegExp(escapeRegex(q.search), "i") }, { code: new RegExp(escapeRegex(q.search), "i") }];

  const { skip, limit, sort } = pageParams(q, ["name", "code", "type", "coverageLimit", "createdAt"], "name");
  const [rows, total] = await Promise.all([
    Product.find(filter).sort(sort).skip(skip).limit(limit).populate("formId", "name latestVersion").populate("workflowId", "name latestVersion").lean(),
    Product.countDocuments(filter),
  ]);
  return paginated(res, rows, buildPagination(q.page, q.limit, total));
}

export async function getProduct(req: Request, res: Response) {
  const product = await Product.findOne({ _id: req.params.id, organizationId: tenantId(req) })
    .populate("formId", "name latestVersion hasUnpublishedChanges")
    .populate("workflowId", "name latestVersion hasUnpublishedChanges")
    .lean();
  if (!product) throw notFound("Product");
  return ok(res, product);
}

export async function createProduct(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof createProductBody>;
  await analyzeWorkflowRefs(organizationId, body.formId, body.workflowId);
  if (await Product.exists({ organizationId, code: body.code })) throw conflict(`Product code ${body.code} already exists`);
  const product = await Product.create({ ...body, organizationId });
  await recordAudit({ organizationId, actor: authUser(req), entityType: "product", entityId: product._id, action: "product.created", summary: `Product "${product.name}" created` });
  return created(res, product, "Product created");
}

export async function updateProduct(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof updateProductBody>;
  const product = await Product.findOne({ _id: req.params.id, organizationId });
  if (!product) throw notFound("Product");
  await analyzeWorkflowRefs(organizationId, body.formId, body.workflowId);

  const before = product.toObject();
  Object.assign(product, body);
  await product.save();
  const pick = (p: Record<string, unknown>) => ({ name: p.name, coverageLimit: p.coverageLimit, deductible: p.deductible, isActive: p.isActive, formId: String(p.formId ?? ""), workflowId: String(p.workflowId ?? ""), eligibilityRules: p.eligibilityRules, requiredDocuments: p.requiredDocuments });
  await recordAudit({
    organizationId,
    actor: authUser(req),
    entityType: "product",
    entityId: product._id,
    action: "product.updated",
    summary: `Product "${product.name}" updated`,
    changes: diffObjects(pick(before), pick(product.toObject())),
  });
  return ok(res, product, "Product updated");
}

/** Lightweight lookups for the product editor dropdowns. */
export async function productOptions(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const [forms, workflows] = await Promise.all([
    Form.find({ organizationId, isTemplate: false }).select("name latestVersion insuranceType").lean(),
    Workflow.find({ organizationId }).select("name latestVersion").lean(),
  ]);
  return ok(res, { forms, workflows });
}
