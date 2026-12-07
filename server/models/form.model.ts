import { Schema, model, type InferSchemaType } from "mongoose";
import { INSURANCE_TYPES } from "../../shared/types";

/**
 * A form "family". The editable draft lives here; every publish freezes an immutable FormVersion.
 * Claims point at a FormVersion, so editing/publishing never changes an in-flight claim.
 */
const formSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    insuranceType: { type: String, enum: INSURANCE_TYPES, default: "other" },
    draftSchema: { type: Schema.Types.Mixed, required: true },
    hasUnpublishedChanges: { type: Boolean, default: true },
    latestVersion: { type: Number, default: 0 },
    latestVersionId: { type: Schema.Types.ObjectId, ref: "FormVersion", default: null },
    /** Reusable template other forms can be cloned from. */
    isTemplate: { type: Boolean, default: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export type FormDoc = InferSchemaType<typeof formSchema>;
export const Form = model("Form", formSchema);

const formVersionSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    formId: { type: Schema.Types.ObjectId, ref: "Form", required: true },
    version: { type: Number, required: true },
    definition: { type: Schema.Types.Mixed, required: true },
    changelog: { type: String, default: "" },
    publishedBy: { type: Schema.Types.ObjectId, ref: "User" },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

formVersionSchema.index({ formId: 1, version: 1 }, { unique: true });

export type FormVersionDoc = InferSchemaType<typeof formVersionSchema>;
export const FormVersion = model("FormVersion", formVersionSchema);
