import { collectConditionFields, evaluateGroup, type Scope } from "./conditions";
import type { WorkflowDefinition, WorkflowStage } from "./types";

/**
 * Workflow engine — pure functions, no DB access. The claim service persists the results.
 *
 * Routing model: stages are an ordered list. When a claim leaves a stage, the next stage is the
 * first later stage whose `entryCondition` matches the claim context (amount, insurance type,
 * submitted data, rule-engine flags). If no stage matches, the claim is approved.
 */

export interface WorkflowIssue {
  path: string;
  message: string;
}

/** Paths available to workflow / rule conditions. */
export const CONTEXT_PATHS = ["amount", "insuranceType", "productCode", "priority", "flags.*", "data.*"];

function isKnownContextPath(path: string): boolean {
  return ["amount", "insuranceType", "productCode", "priority"].includes(path) || /^(flags|data)\.[a-zA-Z0-9_.]+$/.test(path);
}

export function analyzeWorkflow(definition: WorkflowDefinition): WorkflowIssue[] {
  const issues: WorkflowIssue[] = [];
  const { stages } = definition;
  if (!stages.length) issues.push({ path: "stages", message: "Workflow needs at least one stage" });
  if (!stages.some((s) => s.type === "approval")) issues.push({ path: "stages", message: "Workflow needs at least one approval stage" });

  const keys = new Set<string>();
  stages.forEach((stage, i) => {
    const path = `stages[${i}]`;
    if (!/^[a-z][a-z0-9_]*$/.test(stage.key)) issues.push({ path, message: `Stage key "${stage.key}" must be snake_case` });
    if (keys.has(stage.key)) issues.push({ path, message: `Duplicate stage key "${stage.key}"` });
    keys.add(stage.key);
    if (stage.requiredApprovals < 1) issues.push({ path, message: `"${stage.name}" needs at least 1 approval` });
    if (stage.slaHours <= 0) issues.push({ path, message: `"${stage.name}" SLA must be positive` });
    if (stage.escalateToRole && stage.escalateToRole === stage.assigneeRole) {
      issues.push({ path, message: `"${stage.name}" cannot escalate to the same role` });
    }
    for (const field of [...collectConditionFields(stage.entryCondition), ...collectConditionFields(stage.autoRejectWhen)]) {
      if (!isKnownContextPath(field)) issues.push({ path, message: `"${stage.name}" uses unknown path "${field}" (use amount, insuranceType, data.<key>, flags.<name>)` });
    }
  });
  // The first stage must always apply, otherwise a claim could skip every review.
  if (stages[0]?.entryCondition?.conditions.length) {
    issues.push({ path: "stages[0]", message: "The first stage cannot be conditional" });
  }
  return issues;
}

export interface ClaimContext extends Scope {
  amount: number;
  insuranceType: string;
  productCode: string;
  priority: string;
  data: Record<string, unknown>;
  flags: Record<string, unknown>;
}

export type StageResolution =
  | { kind: "stage"; index: number; stage: WorkflowStage }
  | { kind: "auto_rejected"; index: number; stage: WorkflowStage; reason: string }
  | { kind: "completed" };

/**
 * Finds the next applicable stage after `fromIndex` (use -1 to start a new claim).
 * Stages whose entry condition fails are skipped (conditional routing).
 */
export function resolveNextStage(definition: WorkflowDefinition, fromIndex: number, context: ClaimContext): StageResolution {
  for (let i = fromIndex + 1; i < definition.stages.length; i++) {
    const stage = definition.stages[i];
    if (!evaluateGroup(stage.entryCondition, context)) continue;
    if (stage.autoRejectWhen?.conditions.length && evaluateGroup(stage.autoRejectWhen, context)) {
      return { kind: "auto_rejected", index: i, stage, reason: stage.autoRejectReason || `Rejected by rule at stage "${stage.name}"` };
    }
    return { kind: "stage", index: i, stage };
  }
  return { kind: "completed" };
}

/** Preview of the full route a claim would take — shown in the workflow builder simulator. */
export function previewRoute(definition: WorkflowDefinition, context: ClaimContext): Array<{ stage: WorkflowStage; applies: boolean }> {
  return definition.stages.map((stage, i) => ({
    stage,
    applies: i === 0 || evaluateGroup(stage.entryCondition, context),
  }));
}

export function stageDueDate(stage: WorkflowStage, from: Date = new Date()): Date {
  return new Date(from.getTime() + stage.slaHours * 60 * 60 * 1000);
}
