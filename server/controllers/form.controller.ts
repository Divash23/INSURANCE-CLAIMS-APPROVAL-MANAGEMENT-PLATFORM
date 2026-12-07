import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { Form, FormVersion } from "../models/form.model";
import { Product } from "../models/product.model";
import { analyzeFormSchema, validateSubmission } from "../../shared/form-engine";
import type { FormSchema } from "../../shared/types";
import { recordAudit } from "../services/audit.service";
import { publishForm, versionUsage } from "../services/versioning.service";
import { notFound } from "../utils/http-error";
import { buildPagination, escapeRegex, pageParams } from "../utils/pagination";
import { created, ok, paginated } from "../utils/response";
import type { createFormBody, listFormsQuery, previewSubmissionBody, publishBody, updateFormBody } from "../validations/form.validation";

export async function listForms(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const q = query<z.infer<typeof listFormsQuery>>(req);
  const filter: Record<string, unknown> = { organizationId };
  if (q.isTemplate !== undefined) filter.isTemplate = q.isTemplate;
  if (q.insuranceType) filter.insuranceType = q.insuranceType;
  if (q.search) filter.name = new RegExp(escapeRegex(q.search), "i");
  const { skip, limit, sort } = pageParams(q, ["name", "updatedAt", "latestVersion"], "updatedAt");
  const [rows, total] = await Promise.all([
    Form.find(filter).select("-draftSchema").sort(sort).skip(skip).limit(limit).lean(),
    Form.countDocuments(filter),
  ]);
  const products = await Product.find({ organizationId, formId: { $in: rows.map((r) => r._id) } }).select("name formId").lean();
  const data = rows.map((r) => ({ ...r, products: products.filter((p) => String(p.formId) === String(r._id)).map((p) => p.name) }));
  return paginated(res, data, buildPagination(q.page, q.limit, total));
}

export async function getForm(req: Request, res: Response) {
  const form = await Form.findOne({ _id: req.params.id, organizationId: tenantId(req) }).lean();
  if (!form) throw notFound("Form");
  return ok(res, { ...form, issues: analyzeFormSchema(form.draftSchema as FormSchema) });
}

export async function createForm(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const user = authUser(req);
  const body = req.body as z.infer<typeof createFormBody>;
  let draftSchema = body.draftSchema;
  if (body.templateId) {
    const template = await Form.findOne({ _id: body.templateId, organizationId, isTemplate: true }).lean();
    if (!template) throw notFound("Template");
    draftSchema = template.draftSchema as FormSchema;
  }
  const form = await Form.create({ organizationId, name: body.name, description: body.description, insuranceType: body.insuranceType, draftSchema, isTemplate: body.isTemplate, updatedBy: user.id });
  await recordAudit({ organizationId, actor: user, entityType: "form", entityId: form._id, action: "form.created", summary: `Form "${form.name}" created${body.templateId ? " from template" : ""}` });
  return created(res, form, "Form created");
}

/** Saves the DRAFT only. Published versions are immutable and claims never see draft edits. */
export async function updateForm(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof updateFormBody>;
  const form = await Form.findOne({ _id: req.params.id, organizationId });
  if (!form) throw notFound("Form");
  Object.assign(form, body);
  if (body.draftSchema) {
    form.hasUnpublishedChanges = true;
    form.markModified("draftSchema");
  }
  form.updatedBy = authUser(req).id as unknown as typeof form.updatedBy;
  await form.save();
  await recordAudit({ organizationId, actor: authUser(req), entityType: "form", entityId: form._id, action: "form.draft_saved", summary: `Draft of "${form.name}" saved` });
  return ok(res, { ...form.toObject(), issues: analyzeFormSchema(form.draftSchema as FormSchema) }, "Draft saved");
}

export async function publish(req: Request, res: Response) {
  const { changelog } = req.body as z.infer<typeof publishBody>;
  const version = await publishForm(authUser(req), tenantId(req), String(req.params.id), changelog);
  return created(res, version, `Version ${version.version} published`);
}

export async function listVersions(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const versions = await FormVersion.find({ organizationId, formId: req.params.id }).select("-definition").sort({ version: -1 }).populate("publishedBy", "name").lean();
  const usage = await versionUsage(organizationId, "formVersionId", versions.map((v) => v._id));
  return ok(res, versions.map((v) => ({ ...v, claimCount: usage.get(String(v._id)) ?? 0 })));
}

export async function getVersion(req: Request, res: Response) {
  const version = await FormVersion.findOne({ organizationId: tenantId(req), formId: req.params.id, version: Number(req.params.version) }).lean();
  if (!version) throw notFound("Form version");
  return ok(res, version);
}

/** Lets the builder's preview run the exact server-side validation without creating a claim. */
export async function previewSubmission(req: Request, res: Response) {
  const form = await Form.findOne({ _id: req.params.id, organizationId: tenantId(req) }).lean();
  if (!form) throw notFound("Form");
  const { data } = req.body as z.infer<typeof previewSubmissionBody>;
  return ok(res, validateSubmission(form.draftSchema as FormSchema, data));
}
