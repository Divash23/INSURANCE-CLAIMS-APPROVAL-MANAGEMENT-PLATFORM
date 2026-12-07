import { Schema, model, type InferSchemaType } from "mongoose";

/** Same draft → immutable version pattern as forms. */
const workflowSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    draftDefinition: { type: Schema.Types.Mixed, required: true },
    hasUnpublishedChanges: { type: Boolean, default: true },
    latestVersion: { type: Number, default: 0 },
    latestVersionId: { type: Schema.Types.ObjectId, ref: "WorkflowVersion", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export type WorkflowDoc = InferSchemaType<typeof workflowSchema>;
export const Workflow = model("Workflow", workflowSchema);

const workflowVersionSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    workflowId: { type: Schema.Types.ObjectId, ref: "Workflow", required: true },
    version: { type: Number, required: true },
    definition: { type: Schema.Types.Mixed, required: true },
    changelog: { type: String, default: "" },
    publishedBy: { type: Schema.Types.ObjectId, ref: "User" },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

workflowVersionSchema.index({ workflowId: 1, version: 1 }, { unique: true });

export type WorkflowVersionDoc = InferSchemaType<typeof workflowVersionSchema>;
export const WorkflowVersion = model("WorkflowVersion", workflowVersionSchema);
