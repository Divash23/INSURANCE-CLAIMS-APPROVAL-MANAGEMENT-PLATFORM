import type { Request, Response } from "express";
import { Types } from "mongoose";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { AuditLog } from "../models/audit-log.model";
import { Claim } from "../models/claim.model";
import { ClaimDocument } from "../models/document.model";
import { FormVersion } from "../models/form.model";
import { WorkflowVersion } from "../models/workflow.model";
import { loadClaimForUser } from "../services/claim/claim-context";
import { createDraft, updateDraft, withdrawClaim } from "../services/claim/claim-draft.service";
import { submitClaim } from "../services/claim/claim-submit.service";
import { performClaimAction, type ClaimAction } from "../services/claim/claim-workflow.service";
import { renderClaimPdf } from "../services/pdf.service";
import { OPEN_CLAIM_STATUSES } from "../../shared/types";
import { buildPagination, escapeRegex, pageParams } from "../utils/pagination";
import { created, ok, paginated } from "../utils/response";
import type { createClaimBody, listClaimsQuery, submitClaimBody, updateClaimBody, withdrawBody } from "../validations/claim.validation";

const SORTABLE = ["claimNumber", "createdAt", "submittedAt", "amountRequested", "amountApproved", "status", "priority", "currentStage.dueAt", "customerName"];

export async function listClaims(req: Request, res: Response) {
  const user = authUser(req);
  const q = query<z.infer<typeof listClaimsQuery>>(req);
  const filter: Record<string, unknown> = { organizationId: tenantId(req) };
  if (user.role === "customer") filter.customerId = new Types.ObjectId(user.id);
  else filter.status = { $ne: "draft" }; // staff never see customers' unsubmitted drafts

  if (q.status?.length) filter.status = user.role === "customer" ? { $in: q.status } : { $in: q.status.filter((s) => s !== "draft") };
  if (q.insuranceType) filter["product.type"] = q.insuranceType;
  if (q.productId) filter.productId = new Types.ObjectId(q.productId);
  if (q.priority) filter.priority = q.priority;
  if (q.from || q.to) {
    filter.createdAt = { ...(q.from ? { $gte: new Date(q.from) } : {}), ...(q.to ? { $lte: new Date(`${q.to}T23:59:59.999Z`) } : {}) };
  }
  if (q.minAmount !== undefined || q.maxAmount !== undefined) {
    filter.amountRequested = { ...(q.minAmount !== undefined ? { $gte: q.minAmount } : {}), ...(q.maxAmount !== undefined ? { $lte: q.maxAmount } : {}) };
  }
  if (q.mine && user.role !== "customer") {
    filter["currentStage.assigneeRole"] = user.role;
    filter.status = { $in: ["under_review", "pending_approval"] };
  }
  if (q.overdue) {
    filter["currentStage.dueAt"] = { $lt: new Date() };
    filter.status = { $in: OPEN_CLAIM_STATUSES };
  }
  if (q.search) {
    const re = new RegExp(escapeRegex(q.search), "i");
    filter.$or = [{ claimNumber: re }, { customerName: re }, { policyNumber: re }, { title: re }, { "product.name": re }];
  }

  const { skip, limit, sort } = pageParams(q, SORTABLE, "createdAt");
  const [rows, total] = await Promise.all([
    Claim.find(filter).select("-data -stageHistory -ruleResults").sort(sort).skip(skip).limit(limit).lean(),
    Claim.countDocuments(filter),
  ]);
  return paginated(res, rows, buildPagination(q.page, q.limit, total));
}

/** Claim detail bundles the PINNED form + workflow definitions so the UI renders the exact version. */
export async function getClaim(req: Request, res: Response) {
  const user = authUser(req);
  const claim = await loadClaimForUser(user, String(req.params.id));
  if (user.role !== "customer" && claim.status === "draft") return ok(res, null);
  const [formVersion, workflowVersion, documents] = await Promise.all([
    FormVersion.findById(claim.formVersionId).lean(),
    claim.workflowVersionId ? WorkflowVersion.findById(claim.workflowVersionId).lean() : null,
    ClaimDocument.find({ organizationId: claim.organizationId, claimId: claim._id }).sort({ createdAt: -1 }).lean(),
  ]);
  return ok(res, {
    claim: claim.toObject(),
    form: formVersion ? { version: formVersion.version, definition: formVersion.definition } : null,
    workflow: workflowVersion ? { version: workflowVersion.version, definition: workflowVersion.definition } : null,
    documents,
    canAct: Boolean(claim.currentStage && ["under_review", "pending_approval"].includes(claim.status) && claim.currentStage.assigneeRole === user.role && !claim.currentStage.approvals.some((a) => String(a.userId) === user.id)),
  });
}

export async function createClaim(req: Request, res: Response) {
  const body = req.body as z.infer<typeof createClaimBody>;
  return created(res, await createDraft(authUser(req), body.policyId, body.title), "Draft created");
}

export async function updateClaim(req: Request, res: Response) {
  const body = req.body as z.infer<typeof updateClaimBody>;
  return ok(res, await updateDraft(authUser(req), String(req.params.id), body), "Draft saved");
}

export async function submit(req: Request, res: Response) {
  const body = req.body as z.infer<typeof submitClaimBody>;
  return ok(res, await submitClaim(authUser(req), String(req.params.id), body), "Claim submitted");
}

export async function act(req: Request, res: Response) {
  const claim = await performClaimAction(authUser(req), String(req.params.id), req.body as ClaimAction);
  return ok(res, claim, "Decision recorded");
}

export async function withdraw(req: Request, res: Response) {
  const { reason } = req.body as z.infer<typeof withdrawBody>;
  return ok(res, await withdrawClaim(authUser(req), String(req.params.id), reason), "Claim withdrawn");
}

export async function claimTimeline(req: Request, res: Response) {
  const claim = await loadClaimForUser(authUser(req), String(req.params.id));
  const logs = await AuditLog.find({ organizationId: claim.organizationId, claimId: claim._id }).sort({ createdAt: -1 }).limit(200).lean();
  return ok(res, logs);
}

export async function exportPdf(req: Request, res: Response) {
  const claim = await loadClaimForUser(authUser(req), String(req.params.id));
  const formVersion = await FormVersion.findById(claim.formVersionId).lean();
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${claim.claimNumber}.pdf"`);
  renderClaimPdf(JSON.parse(JSON.stringify(claim.toObject())), formVersion?.definition, res);
}
