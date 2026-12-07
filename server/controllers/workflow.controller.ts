import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { Product } from "../models/product.model";
import { Workflow, WorkflowVersion } from "../models/workflow.model";
import type { WorkflowDefinition } from "../../shared/types";
import { analyzeWorkflow, previewRoute, resolveNextStage } from "../../shared/workflow-engine";
import { recordAudit } from "../services/audit.service";
import { publishWorkflow, versionUsage } from "../services/versioning.service";
import { notFound, unprocessable } from "../utils/http-error";
import { buildPagination, escapeRegex, pageParams } from "../utils/pagination";
import { created, ok, paginated } from "../utils/response";
import type { createWorkflowBody, listWorkflowsQuery, simulateWorkflowBody, updateWorkflowBody } from "../validations/workflow.validation";
import type { publishBody } from "../validations/form.validation";

export async function listWorkflows(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const q = query<z.infer<typeof listWorkflowsQuery>>(req);
  const filter: Record<string, unknown> = { organizationId };
  if (q.search) filter.name = new RegExp(escapeRegex(q.search), "i");
  const { skip, limit, sort } = pageParams(q, ["name", "updatedAt", "latestVersion"], "updatedAt");
  const [rows, total] = await Promise.all([Workflow.find(filter).sort(sort).skip(skip).limit(limit).lean(), Workflow.countDocuments(filter)]);
  const products = await Product.find({ organizationId, workflowId: { $in: rows.map((r) => r._id) } }).select("name workflowId").lean();
  const data = rows.map((r) => ({
    ...r,
    stageCount: (r.draftDefinition as WorkflowDefinition).stages.length,
    products: products.filter((p) => String(p.workflowId) === String(r._id)).map((p) => p.name),
  }));
  return paginated(res, data, buildPagination(q.page, q.limit, total));
}

export async function getWorkflow(req: Request, res: Response) {
  const workflow = await Workflow.findOne({ _id: req.params.id, organizationId: tenantId(req) }).lean();
  if (!workflow) throw notFound("Workflow");
  return ok(res, { ...workflow, issues: analyzeWorkflow(workflow.draftDefinition as WorkflowDefinition) });
}

export async function createWorkflow(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof createWorkflowBody>;
  const workflow = await Workflow.create({ ...body, organizationId, updatedBy: authUser(req).id });
  await recordAudit({ organizationId, actor: authUser(req), entityType: "workflow", entityId: workflow._id, action: "workflow.created", summary: `Workflow "${workflow.name}" created` });
  return created(res, { ...workflow.toObject(), issues: analyzeWorkflow(body.draftDefinition) }, "Workflow created");
}

export async function updateWorkflow(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof updateWorkflowBody>;
  const workflow = await Workflow.findOne({ _id: req.params.id, organizationId });
  if (!workflow) throw notFound("Workflow");
  Object.assign(workflow, body);
  if (body.draftDefinition) {
    workflow.hasUnpublishedChanges = true;
    workflow.markModified("draftDefinition");
  }
  await workflow.save();
  await recordAudit({ organizationId, actor: authUser(req), entityType: "workflow", entityId: workflow._id, action: "workflow.draft_saved", summary: `Draft of "${workflow.name}" saved` });
  return ok(res, { ...workflow.toObject(), issues: analyzeWorkflow(workflow.draftDefinition as WorkflowDefinition) }, "Draft saved");
}

export async function publish(req: Request, res: Response) {
  const { changelog } = req.body as z.infer<typeof publishBody>;
  const version = await publishWorkflow(authUser(req), tenantId(req), String(req.params.id), changelog);
  return created(res, version, `Version ${version.version} published`);
}

export async function listVersions(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const versions = await WorkflowVersion.find({ organizationId, workflowId: req.params.id }).sort({ version: -1 }).populate("publishedBy", "name").lean();
  const usage = await versionUsage(organizationId, "workflowVersionId", versions.map((v) => v._id));
  return ok(res, versions.map((v) => ({ ...v, claimCount: usage.get(String(v._id)) ?? 0 })));
}

/** Dry-run: which stages would a claim with these facts go through? */
export async function simulate(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const body = req.body as z.infer<typeof simulateWorkflowBody>;
  const workflow = await Workflow.findOne({ _id: req.params.id, organizationId }).lean();
  if (!workflow) throw notFound("Workflow");
  let definition = workflow.draftDefinition as WorkflowDefinition;
  if (body.source === "published") {
    const version = workflow.latestVersionId ? await WorkflowVersion.findById(workflow.latestVersionId).lean() : null;
    if (!version) throw unprocessable("Workflow has no published version");
    definition = version.definition as WorkflowDefinition;
  }
  const context = { amount: body.amount, insuranceType: body.insuranceType, productCode: body.productCode, priority: body.priority, data: body.data, flags: body.flags };
  return ok(res, {
    route: previewRoute(definition, context).map((r) => ({ key: r.stage.key, name: r.stage.name, role: r.stage.assigneeRole, applies: r.applies })),
    firstStage: resolveNextStage(definition, -1, context),
  });
}
