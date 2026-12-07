import type { ClaimStatus, FormSchema, InsuranceType, Priority, Primitive, StaffRole, WorkflowDefinition } from "@shared/types";

/** Client-side shapes of the claim API responses (server: claim.model / document.model / audit-log.model). */

export interface ClaimProductRef {
  name?: string;
  code?: string;
  type?: InsuranceType;
}

export interface StageApproval {
  userId: string;
  name: string;
  comment?: string;
  at: string;
}

export interface CurrentStage {
  index: number;
  key: string;
  name: string;
  type: "review" | "approval";
  assigneeRole: StaffRole;
  requiredApprovals: number;
  approvals: StageApproval[];
  enteredAt: string;
  dueAt: string;
  escalated: boolean;
  escalatedAt?: string | null;
}

export type StageOutcome = "approved" | "forwarded" | "rejected" | "auto_rejected" | "skipped" | "info_requested" | "escalated";

export interface StageHistoryEntry {
  index: number;
  key: string;
  name: string;
  enteredAt?: string;
  exitedAt?: string;
  outcome: StageOutcome;
  actorId?: string | null;
  actorName?: string;
  comment?: string;
}

export interface RequiredDocument {
  key: string;
  label: string;
  source: "product" | "rule" | "officer";
  mandatory: boolean;
}

export interface InfoRequest {
  message: string;
  documents: string[];
  requestedByName?: string;
  requestedAt?: string;
  respondedAt?: string | null;
}

/** Row returned by `GET /api/claims` (data/stageHistory/ruleResults are excluded server-side). */
export interface ClaimListItem {
  _id: string;
  claimNumber: string;
  title?: string;
  product?: ClaimProductRef;
  policyNumber: string;
  customerName: string;
  amountRequested: number;
  amountApproved: number | null;
  currency: string;
  status: ClaimStatus;
  priority: Priority;
  currentStage: CurrentStage | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimRecord extends ClaimListItem {
  formVersion: number;
  workflowVersion: number | null;
  data: Record<string, unknown>;
  maxPayable: number | null;
  flags: Record<string, Primitive>;
  ruleResults: { matched: Array<{ name: string; reason: string }>; notes: string[] };
  requiredDocuments: RequiredDocument[];
  stageHistory: StageHistoryEntry[];
  infoRequest: InfoRequest | null;
  decisionReason?: string;
  decidedAt?: string | null;
  incidentDate?: string | null;
  processingHours?: number | null;
}

export type DocumentStatus = "pending" | "verified" | "rejected";

export interface DocumentComment {
  _id: string;
  name: string;
  role: string;
  text: string;
  at: string;
}

export interface ClaimDocumentRecord {
  _id: string;
  docType: string;
  fieldKey: string | null;
  originalName: string;
  mimeType: string;
  size: number;
  status: DocumentStatus;
  uploadedByName: string;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  comments: DocumentComment[];
  createdAt: string;
}

export interface ClaimDetail {
  claim: ClaimRecord;
  form: { version: number; definition: FormSchema } | null;
  workflow: { version: number; definition: WorkflowDefinition } | null;
  documents: ClaimDocumentRecord[];
  canAct: boolean;
}

export interface AuditEntry {
  _id: string;
  action: string;
  summary: string;
  actorName: string;
  actorRole: string;
  changes: Array<{ field: string; from: unknown; to: unknown }>;
  createdAt: string;
}
