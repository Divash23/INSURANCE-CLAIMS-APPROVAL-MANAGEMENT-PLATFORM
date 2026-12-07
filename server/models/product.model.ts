import { Schema, model, type InferSchemaType } from "mongoose";
import { INSURANCE_TYPES } from "../../shared/types";

const requiredDocumentSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    description: { type: String, default: "" },
    mandatory: { type: Boolean, default: true },
  },
  { _id: false },
);

const productSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    type: { type: String, enum: INSURANCE_TYPES, required: true },
    description: { type: String, default: "" },
    coverageLimit: { type: Number, required: true, min: 0 },
    deductible: { type: Number, default: 0, min: 0 },
    /** Claims must be filed within N days of the incident. */
    claimWindowDays: { type: Number, default: 90 },
    /** ConditionGroup over { amount, data.*, policy.* } that must hold for a claim to be accepted. */
    eligibilityRules: { type: Schema.Types.Mixed, default: null },
    requiredDocuments: { type: [requiredDocumentSchema], default: [] },
    formId: { type: Schema.Types.ObjectId, ref: "Form", default: null },
    workflowId: { type: Schema.Types.ObjectId, ref: "Workflow", default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

productSchema.index({ organizationId: 1, code: 1 }, { unique: true });

export type ProductDoc = InferSchemaType<typeof productSchema>;
export const Product = model("Product", productSchema);
