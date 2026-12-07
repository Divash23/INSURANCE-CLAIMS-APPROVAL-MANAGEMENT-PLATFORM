import type { AuthUser } from "../../middlewares/auth.middleware";
import type { ClaimHydrated } from "../../models/claim.model";
import { ClaimDocument } from "../../models/document.model";
import type { WorkflowDefinition } from "../../../shared/types";
import { resolveNextStage, stageDueDate, type StageResolution } from "../../../shared/workflow-engine";
import { conflict, forbidden, unprocessable } from "../../utils/http-error";
import { recordAudit } from "../audit.service";
import { emitWebhook, notifyRole, notifyUsers } from "../notification.service";
import { claimContext, hoursBetween, loadClaimForUser, pinnedWorkflow } from "./claim-context";

/**
 * Workflow transitions. The routing decision itself is the pure `resolveNextStage` from
 * shared/workflow-engine; this service applies it to the claim, writes history/audit and notifies.
 */

function closeClaim(claim: ClaimHydrated, status: "approved" | "rejected", reason: string) {
  const now = new Date();
  claim.status = status;
  claim.decisionReason = reason;
  claim.decidedAt = now;
  claim.currentStage = null;
  if (claim.submittedAt) claim.processingHours = hoursBetween(claim.submittedAt, now);
}

/** Applies a routing decision: enter a stage, auto-reject, or approve when the workflow is complete. */
export async function applyResolution(
  claim: ClaimHydrated,
  definition: WorkflowDefinition,
  fromIndex: number,
  resolution: StageResolution,
  actor: AuthUser | null,
  approvedAmount?: number,
): Promise<void> {
  const now = new Date();
  const landedAt = resolution.kind === "completed" ? definition.stages.length : resolution.index;

  // Record stages that conditional routing skipped, so the timeline explains WHY they were bypassed.
  for (let i = fromIndex + 1; i < landedAt; i++) {
    const skipped = definition.stages[i];
    claim.stageHistory.push({ index: i, key: skipped.key, name: skipped.name, enteredAt: now, exitedAt: now, outcome: "skipped", actorName: "System", comment: "Entry condition not met" });
  }

  if (resolution.kind === "stage") {
    const { stage, index } = resolution;
    claim.currentStage = {
      index,
      key: stage.key,
      name: stage.name,
      type: stage.type,
      assigneeRole: stage.assigneeRole,
      requiredApprovals: stage.requiredApprovals,
      approvals: [],
      enteredAt: now,
      dueAt: stageDueDate(stage, now),
      escalated: false,
      escalatedAt: null,
    } as unknown as ClaimHydrated["currentStage"];
    claim.status = stage.type === "review" ? "under_review" : "pending_approval";
    await claim.save();
    await notifyRole(claim.organizationId, stage.assigneeRole, {
      type: "claim_assigned",
      title: `Claim ${claim.claimNumber} needs ${stage.type === "review" ? "review" : "approval"}`,
      message: `${claim.customerName} • ${claim.product?.name} • ${claim.currency} ${claim.amountRequested.toLocaleString("en-IN")} — stage "${stage.name}"`,
      claimId: claim._id,
    });
    await recordAudit({
      organizationId: claim.organizationId,
      actor,
      entityType: "claim",
      entityId: claim._id,
      claimId: claim._id,
      action: "workflow.stage_entered",
      summary: `Moved to stage "${stage.name}" (${stage.assigneeRole})`,
      meta: { stageKey: stage.key, stageIndex: index, workflowVersion: claim.workflowVersion },
    });
    return;
  }

  if (resolution.kind === "auto_rejected") {
    claim.stageHistory.push({ index: resolution.index, key: resolution.stage.key, name: resolution.stage.name, enteredAt: now, exitedAt: now, outcome: "auto_rejected", actorName: "System", comment: resolution.reason });
    closeClaim(claim, "rejected", resolution.reason);
    await claim.save();
    await afterDecision(claim, actor, "rejected");
    return;
  }

  const cap = claim.maxPayable ?? claim.amountRequested;
  claim.amountApproved = Math.min(approvedAmount ?? claim.amountRequested, cap);
  closeClaim(claim, "approved", "All workflow stages approved");
  await claim.save();
  await afterDecision(claim, actor, "approved");
}

async function afterDecision(claim: ClaimHydrated, actor: AuthUser | null, decision: "approved" | "rejected") {
  const approved = decision === "approved";
  await notifyUsers([claim.customerId], {
    organizationId: claim.organizationId,
    type: approved ? "claim_approved" : "claim_rejected",
    title: `Claim ${claim.claimNumber} ${decision}`,
    message: approved
      ? `Approved amount: ${claim.currency} ${(claim.amountApproved ?? 0).toLocaleString("en-IN")}`
      : `Reason: ${claim.decisionReason}`,
    claimId: claim._id,
  });
  await recordAudit({
    organizationId: claim.organizationId,
    actor,
    entityType: "claim",
    entityId: claim._id,
    claimId: claim._id,
    action: `claim.${decision}`,
    summary: approved ? `Claim approved for ${claim.currency} ${claim.amountApproved}` : `Claim rejected: ${claim.decisionReason}`,
    changes: [{ field: "status", from: "in_workflow", to: decision }],
  });
  await emitWebhook(claim.organizationId, `claim.${decision}`, {
    claimNumber: claim.claimNumber,
    amountRequested: claim.amountRequested,
    amountApproved: claim.amountApproved,
    reason: claim.decisionReason,
  });
}

export type ClaimAction =
  | { action: "approve"; comment?: string; approvedAmount?: number }
  | { action: "reject"; comment: string }
  | { action: "request_info"; comment: string; documents?: string[] };

/** Guards shared by every staff decision — this is where unauthorized approval attempts are stopped. */
function assertCanAct(user: AuthUser, claim: ClaimHydrated) {
  if (!claim.currentStage || !["under_review", "pending_approval"].includes(claim.status)) {
    throw conflict(`Claim is "${claim.status}" and is not waiting for a decision`);
  }
  if (claim.currentStage.assigneeRole !== user.role) {
    throw forbidden(`Stage "${claim.currentStage.name}" can only be actioned by ${claim.currentStage.assigneeRole.replace("_", " ")}s`);
  }
  if (String(claim.customerId) === user.id) throw forbidden("You cannot decide on your own claim");
}

async function assertDocumentsVerified(claim: ClaimHydrated) {
  const mandatory = claim.requiredDocuments.filter((d) => d.mandatory).map((d) => d.key);
  if (!mandatory.length) return;
  const docs = await ClaimDocument.find({ organizationId: claim.organizationId, claimId: claim._id, docType: { $in: mandatory } }).lean();
  const unverified = mandatory.filter((key) => !docs.some((d) => d.docType === key && d.status === "verified"));
  if (unverified.length) throw unprocessable(`Verify mandatory documents before approving: ${unverified.join(", ")}`);
}

export async function performClaimAction(user: AuthUser, claimId: string, input: ClaimAction) {
  const claim = await loadClaimForUser(user, claimId);
  assertCanAct(user, claim);
  const definition = await pinnedWorkflow(claim);
  const stageIndex = claim.currentStage!.index;
  const stage = definition.stages[stageIndex];
  const now = new Date();

  if (input.action === "reject") {
    claim.stageHistory.push({ index: stageIndex, key: stage.key, name: stage.name, enteredAt: claim.currentStage!.enteredAt, exitedAt: now, outcome: "rejected", actorId: user.id, actorName: user.name, comment: input.comment });
    closeClaim(claim, "rejected", input.comment);
    await claim.save();
    await afterDecision(claim, user, "rejected");
    return claim;
  }

  if (input.action === "request_info") {
    if (!stage.allowRequestInfo) throw unprocessable(`Stage "${stage.name}" does not allow requesting more information`);
    claim.status = "info_requested";
    claim.infoRequest = { message: input.comment, documents: input.documents ?? [], requestedBy: user.id, requestedByName: user.name, requestedAt: now, respondedAt: null } as unknown as ClaimHydrated["infoRequest"];
    for (const key of input.documents ?? []) {
      if (!claim.requiredDocuments.some((d) => d.key === key)) claim.requiredDocuments.push({ key, label: key.replace(/_/g, " "), source: "officer", mandatory: true });
    }
    claim.stageHistory.push({ index: stageIndex, key: stage.key, name: stage.name, enteredAt: claim.currentStage!.enteredAt, exitedAt: now, outcome: "info_requested", actorId: user.id, actorName: user.name, comment: input.comment });
    await claim.save();
    await notifyUsers([claim.customerId], { organizationId: claim.organizationId, type: "info_requested", title: `More information needed for ${claim.claimNumber}`, message: input.comment, claimId: claim._id });
    await recordAudit({ organizationId: claim.organizationId, actor: user, entityType: "claim", entityId: claim._id, claimId: claim._id, action: "claim.info_requested", summary: `Additional information requested at "${stage.name}"`, changes: [{ field: "status", from: stage.type === "review" ? "under_review" : "pending_approval", to: "info_requested" }], meta: { documents: input.documents ?? [] } });
    await emitWebhook(claim.organizationId, "claim.info_requested", { claimNumber: claim.claimNumber, message: input.comment });
    return claim;
  }

  // ---- approve / forward ----
  if (claim.currentStage!.approvals.some((a) => String(a.userId) === user.id)) {
    throw conflict("You have already approved this stage — another approver is required");
  }
  if (stage.requireVerifiedDocuments) await assertDocumentsVerified(claim);
  if (input.approvedAmount !== undefined && input.approvedAmount > (claim.maxPayable ?? claim.amountRequested)) {
    throw unprocessable(`Approved amount cannot exceed the payable limit of ${claim.maxPayable ?? claim.amountRequested}`);
  }

  claim.currentStage!.approvals.push({ userId: user.id, name: user.name, comment: input.comment ?? "", at: now });
  const approvals = claim.currentStage!.approvals.length;
  const outcome = stage.type === "review" ? "forwarded" : "approved";

  await recordAudit({
    organizationId: claim.organizationId,
    actor: user,
    entityType: "claim",
    entityId: claim._id,
    claimId: claim._id,
    action: `workflow.${outcome}`,
    summary: `${stage.name}: ${outcome} by ${user.name} (${approvals}/${stage.requiredApprovals})`,
    meta: { stageKey: stage.key, comment: input.comment ?? "" },
  });

  // Parallel approval: wait until N distinct approvers have signed off.
  if (approvals < stage.requiredApprovals) {
    claim.markModified("currentStage");
    await claim.save();
    return claim;
  }

  claim.stageHistory.push({ index: stageIndex, key: stage.key, name: stage.name, enteredAt: claim.currentStage!.enteredAt, exitedAt: now, outcome, actorId: user.id, actorName: user.name, comment: input.comment ?? "" });
  const resolution = resolveNextStage(definition, stageIndex, claimContext(claim));
  await applyResolution(claim, definition, stageIndex, resolution, user, input.approvedAmount);
  return claim;
}
