import { Claim } from "../models/claim.model";
import { WorkflowVersion } from "../models/workflow.model";
import type { WorkflowDefinition } from "../../shared/types";
import { recordAudit } from "./audit.service";
import { emitWebhook, notifyRole } from "./notification.service";

/**
 * Automatic escalation. Finds claims whose current stage breached its SLA and hands the stage to
 * the configured escalation role (or alerts org admins when none is configured). Idempotent:
 * a stage escalates at most once, so running the job repeatedly is safe.
 */
export async function runSlaEscalation(now = new Date(), organizationId?: string): Promise<{ escalated: number }> {
  const filter: Record<string, unknown> = {
    status: { $in: ["under_review", "pending_approval"] },
    "currentStage.dueAt": { $lt: now },
    "currentStage.escalated": false,
  };
  if (organizationId) filter.organizationId = organizationId;

  const overdue = await Claim.find(filter).limit(200);
  let escalated = 0;
  for (const claim of overdue) {
    const version = await WorkflowVersion.findById(claim.workflowVersionId).lean();
    const stage = (version?.definition as WorkflowDefinition | undefined)?.stages[claim.currentStage!.index];
    const fromRole = claim.currentStage!.assigneeRole;
    const toRole = stage?.escalateToRole ?? null;

    claim.currentStage!.escalated = true;
    claim.currentStage!.escalatedAt = now;
    if (toRole) claim.currentStage!.assigneeRole = toRole;
    claim.priority = "urgent";
    claim.stageHistory.push({
      index: claim.currentStage!.index,
      key: claim.currentStage!.key,
      name: claim.currentStage!.name,
      enteredAt: claim.currentStage!.enteredAt,
      exitedAt: now,
      outcome: "escalated",
      actorName: "SLA monitor",
      comment: toRole ? `SLA breached — escalated from ${fromRole} to ${toRole}` : "SLA breached — admins alerted",
    });
    claim.markModified("currentStage");
    try {
      await claim.save();
    } catch {
      continue; // someone acted on the claim meanwhile — nothing to escalate
    }
    escalated++;

    await notifyRole(claim.organizationId, toRole ?? "org_admin", {
      type: "claim_escalated",
      title: `Escalated: ${claim.claimNumber} breached its SLA`,
      message: `Stage "${claim.currentStage!.name}" was due ${claim.currentStage!.dueAt.toISOString().slice(0, 16).replace("T", " ")}`,
      claimId: claim._id,
    });
    await recordAudit({
      organizationId: claim.organizationId,
      actor: null,
      entityType: "claim",
      entityId: claim._id,
      claimId: claim._id,
      action: "workflow.escalated",
      summary: toRole ? `SLA breached at "${claim.currentStage!.name}" — reassigned to ${toRole}` : `SLA breached at "${claim.currentStage!.name}"`,
      changes: toRole ? [{ field: "currentStage.assigneeRole", from: fromRole, to: toRole }] : [],
    });
    await emitWebhook(claim.organizationId, "claim.escalated", { claimNumber: claim.claimNumber, stage: claim.currentStage!.key, toRole });
  }
  return { escalated };
}

let timer: NodeJS.Timeout | null = null;

export function startSlaMonitor(intervalMs: number): void {
  if (timer) return;
  timer = setInterval(() => {
    runSlaEscalation().catch((error) => console.error("[SLA] [Scan] Error:", error));
  }, intervalMs);
  timer.unref();
}
