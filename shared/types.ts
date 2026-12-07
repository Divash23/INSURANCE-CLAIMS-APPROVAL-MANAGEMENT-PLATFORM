/**
 * Shared domain types used by BOTH the Express API and the Next.js UI.
 * Keeping them in one place guarantees the form renderer, the backend validator,
 * the workflow engine and the rule engine all speak the same JSON schema.
 */

// ---------- Roles ----------
export const ROLES = ["super_admin", "org_admin", "claims_officer", "reviewer", "customer"] as const;
export type Role = (typeof ROLES)[number];

/** Roles that can be assigned to a workflow stage. */
export const STAFF_ROLES = ["org_admin", "claims_officer", "reviewer"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

// ---------- Claim lifecycle ----------
export const CLAIM_STATUSES = [
  "draft",
  "submitted",
  "under_review",
  "info_requested",
  "pending_approval",
  "approved",
  "rejected",
  "withdrawn",
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/** Statuses where the claim is still moving through the workflow. */
export const OPEN_CLAIM_STATUSES: ClaimStatus[] = ["submitted", "under_review", "info_requested", "pending_approval"];
export const FINAL_CLAIM_STATUSES: ClaimStatus[] = ["approved", "rejected", "withdrawn"];

export const INSURANCE_TYPES = ["vehicle", "property", "travel", "health", "life", "other"] as const;
export type InsuranceType = (typeof INSURANCE_TYPES)[number];

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

// ---------- Conditions (shared by form logic, workflow routing and rule engine) ----------
export const OPERATORS = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "not_in",
  "contains",
  "is_empty",
  "is_not_empty",
  "is_true",
  "is_false",
] as const;
export type Operator = (typeof OPERATORS)[number];

export type Primitive = string | number | boolean;

export interface Condition {
  /** Field key (forms) or dotted path such as `amount`, `data.vehicle_type`, `flags.highValue` (rules/workflows). */
  field: string;
  operator: Operator;
  value?: Primitive | Primitive[];
}

export interface ConditionGroup {
  combinator: "and" | "or";
  conditions: Array<Condition | ConditionGroup>;
}

// ---------- Dynamic forms ----------
export const FIELD_TYPES = [
  "text",
  "textarea",
  "number",
  "date",
  "select",
  "radio",
  "checkbox",
  "file",
  "group",
  "calculated",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface FieldOption {
  label: string;
  value: string;
}

export interface FieldValidation {
  min?: number;
  max?: number;
  integer?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  patternMessage?: string;
  /** ISO date (YYYY-MM-DD) or the token "today". */
  minDate?: string;
  maxDate?: string;
  /** checkbox with options */
  minSelected?: number;
  maxSelected?: number;
  /** file */
  maxFiles?: number;
  allowedFileTypes?: string[];
  maxFileSizeMB?: number;
}

export interface FormField {
  id: string;
  /** Machine key — stored in claim data, referenced by conditions/formulas. Unique across the whole form. */
  key: string;
  label: string;
  type: FieldType;
  helpText?: string;
  placeholder?: string;
  required?: boolean;
  /** Field becomes required only when this condition is true. */
  requiredWhen?: ConditionGroup;
  /** Field is shown (and validated/stored) only when this condition is true. */
  visibleWhen?: ConditionGroup;
  options?: FieldOption[];
  validation?: FieldValidation;
  /** calculated: safe arithmetic expression, e.g. `{repair_cost} + sum({items.amount}) - {deductible}` */
  formula?: string;
  /** group: child fields of each repeatable item */
  fields?: FormField[];
  minItems?: number;
  maxItems?: number;
  /** Marks the numeric field that represents the claimed amount. */
  isClaimAmount?: boolean;
}

export interface FormSection {
  id: string;
  title: string;
  description?: string;
  /** Branching: the whole step is skipped unless this condition (on previous answers) is true. */
  visibleWhen?: ConditionGroup;
  fields: FormField[];
}

export interface FormSchema {
  sections: FormSection[];
}

// ---------- Workflows ----------
export interface WorkflowStage {
  key: string;
  name: string;
  /** review = claims officer verifies & forwards; approval = decision stage. */
  type: "review" | "approval";
  assigneeRole: StaffRole;
  /** >1 turns the stage into a parallel approval: N distinct users must approve. */
  requiredApprovals: number;
  /** Conditional routing — the stage is entered only when this is true; otherwise it is skipped. */
  entryCondition?: ConditionGroup;
  /** Rejection rule — evaluated when the stage is entered; true => claim is auto-rejected. */
  autoRejectWhen?: ConditionGroup;
  autoRejectReason?: string;
  /** SLA for this stage, used to compute the claim's due date. */
  slaHours: number;
  /** Escalation requirement once the SLA is breached. */
  escalateToRole?: StaffRole;
  /** Approvers must not approve while mandatory documents are unverified. */
  requireVerifiedDocuments?: boolean;
  allowRequestInfo: boolean;
}

export interface WorkflowDefinition {
  stages: WorkflowStage[];
}

// ---------- Rule engine ----------
export type RuleAction =
  | { type: "require_senior_approval" }
  | { type: "request_documents"; documents: Array<{ key: string; label: string }> }
  | { type: "set_flag"; flag: string; value: Primitive }
  | { type: "set_priority"; priority: Priority }
  | { type: "add_note"; message: string };

export interface BusinessRuleDefinition {
  id?: string;
  name: string;
  condition: ConditionGroup;
  actions: RuleAction[];
  /** Lower runs first. */
  order: number;
  stopProcessing?: boolean;
}

// ---------- API envelopes ----------
export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
  pagination?: Pagination;
}

export interface ApiError {
  success: false;
  message: string;
  errors?: Record<string, string> | string[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
