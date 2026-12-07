import type { StaffRole, WorkflowDefinition, WorkflowStage } from "@shared/types";
import type { StageResolution, WorkflowIssue } from "@shared/workflow-engine";

export interface WorkflowSummary {
  _id: string;
  name: string;
  description: string;
  stageCount: number;
  latestVersion: number;
  hasUnpublishedChanges: boolean;
  products: string[];
  updatedAt: string;
}

export interface WorkflowDetail {
  _id: string;
  name: string;
  description: string;
  draftDefinition: WorkflowDefinition;
  latestVersion: number;
  hasUnpublishedChanges: boolean;
  updatedAt: string;
  issues: WorkflowIssue[];
}

export interface WorkflowVersionRow {
  _id: string;
  version: number;
  changelog: string;
  publishedAt: string;
  publishedBy?: { _id: string; name: string } | null;
  claimCount: number;
  definition: WorkflowDefinition;
}

export interface SimulationResult {
  route: Array<{ key: string; name: string; role: StaffRole; applies: boolean }>;
  firstStage: StageResolution;
}

export const ROLE_SHORT: Record<StaffRole, string> = {
  org_admin: "Org admin",
  claims_officer: "Claims officer",
  reviewer: "Reviewer",
};

export function newStage(existing: WorkflowStage[]): WorkflowStage {
  let n = existing.length + 1;
  while (existing.some((s) => s.key === `stage_${n}`)) n++;
  return {
    key: `stage_${n}`,
    name: `Stage ${n}`,
    type: "approval",
    assigneeRole: "reviewer",
    requiredApprovals: 1,
    slaHours: 48,
    allowRequestInfo: true,
  };
}

/** Sensible starting point: officer review → reviewer approval. */
export function defaultDefinition(): WorkflowDefinition {
  return {
    stages: [
      { key: "initial_review", name: "Initial review", type: "review", assigneeRole: "claims_officer", requiredApprovals: 1, slaHours: 48, escalateToRole: "org_admin", requireVerifiedDocuments: true, allowRequestInfo: true },
      { key: "approval", name: "Approval", type: "approval", assigneeRole: "reviewer", requiredApprovals: 1, slaHours: 72, escalateToRole: "org_admin", allowRequestInfo: true },
    ],
  };
}

/** "Initial Review" → "initial_review" */
export function toSnakeCase(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .replace(/_+$/, "")
    .slice(0, 64);
}

/** Groups analyzer issues by stage index (`stages[2]` → 2); workflow-level issues use -1. */
export function issuesByStage(issues: WorkflowIssue[]): Map<number, string[]> {
  const map = new Map<number, string[]>();
  for (const issue of issues) {
    const m = /^stages\[(\d+)\]/.exec(issue.path);
    const idx = m ? Number(m[1]) : -1;
    map.set(idx, [...(map.get(idx) ?? []), issue.message]);
  }
  return map;
}
