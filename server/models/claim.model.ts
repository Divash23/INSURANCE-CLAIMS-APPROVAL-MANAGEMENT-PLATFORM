import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";
import { CLAIM_STATUSES, PRIORITIES, STAFF_ROLES } from "../../shared/types";

const approvalSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true },
    comment: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const currentStageSchema = new Schema(
  {
    index: { type: Number, required: true },
    key: { type: String, required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ["review", "approval"], required: true },
    assigneeRole: { type: String, enum: STAFF_ROLES, required: true },
    requiredApprovals: { type: Number, default: 1 },
    approvals: { type: [approvalSchema], default: [] },
    enteredAt: { type: Date, required: true },
    dueAt: { type: Date, required: true },
    escalated: { type: Boolean, default: false },
    escalatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const stageHistorySchema = new Schema(
  {
    index: Number,
    key: String,
    name: String,
    enteredAt: Date,
    exitedAt: Date,
    outcome: { type: String, enum: ["approved", "forwarded", "rejected", "auto_rejected", "skipped", "info_requested", "escalated"] },
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    actorName: { type: String, default: "System" },
    comment: { type: String, default: "" },
  },
  { _id: false },
);

const requiredDocSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    source: { type: String, enum: ["product", "rule", "officer"], default: "product" },
    mandatory: { type: Boolean, default: true },
  },
  { _id: false },
);

const claimSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    claimNumber: { type: String, required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    product: {
      name: String,
      code: String,
      type: { type: String },
    },
    policyId: { type: Schema.Types.ObjectId, ref: "Policy", required: true },
    policyNumber: { type: String, required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    customerName: { type: String, required: true },

    // ---- Version pinning: the exact definitions this claim lives under ----
    formId: { type: Schema.Types.ObjectId, ref: "Form", required: true },
    formVersionId: { type: Schema.Types.ObjectId, ref: "FormVersion", required: true },
    formVersion: { type: Number, required: true },
    workflowId: { type: Schema.Types.ObjectId, ref: "Workflow", default: null },
    workflowVersionId: { type: Schema.Types.ObjectId, ref: "WorkflowVersion", default: null },
    workflowVersion: { type: Number, default: null },

    data: { type: Schema.Types.Mixed, default: {} },
    title: { type: String, default: "" },
    incidentDate: { type: Date, default: null },
    amountRequested: { type: Number, default: 0 },
    amountApproved: { type: Number, default: null },
    /** min(product coverage limit, policy sum insured) minus deductible — computed at submission. */
    maxPayable: { type: Number, default: null },
    currency: { type: String, default: "INR" },

    status: { type: String, enum: CLAIM_STATUSES, default: "draft" },
    priority: { type: String, enum: PRIORITIES, default: "normal" },
    flags: { type: Schema.Types.Mixed, default: {} },
    ruleResults: {
      matched: { type: [{ name: String, reason: String, _id: false }], default: [] },
      notes: { type: [String], default: [] },
    },
    requiredDocuments: { type: [requiredDocSchema], default: [] },

    currentStage: { type: currentStageSchema, default: null },
    stageHistory: { type: [stageHistorySchema], default: [] },
    infoRequest: {
      type: new Schema(
        {
          message: String,
          documents: [String],
          requestedBy: { type: Schema.Types.ObjectId, ref: "User" },
          requestedByName: String,
          requestedAt: Date,
          respondedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: null,
    },
    decisionReason: { type: String, default: "" },
    submittedAt: { type: Date, default: null },
    decidedAt: { type: Date, default: null },
    processingHours: { type: Number, default: null },
  },
  // optimisticConcurrency: two reviewers acting on the same claim at once -> the second save fails (409) instead of overwriting.
  { timestamps: true, minimize: false, optimisticConcurrency: true },
);

claimSchema.index({ organizationId: 1, claimNumber: 1 }, { unique: true });
claimSchema.index({ organizationId: 1, status: 1, submittedAt: -1 });
claimSchema.index({ organizationId: 1, customerId: 1, createdAt: -1 });
claimSchema.index({ organizationId: 1, "currentStage.assigneeRole": 1, "currentStage.dueAt": 1 });
claimSchema.index({ organizationId: 1, "product.type": 1 });

export type ClaimDoc = InferSchemaType<typeof claimSchema>;
export type ClaimHydrated = HydratedDocument<ClaimDoc>;
export const Claim = model("Claim", claimSchema);
