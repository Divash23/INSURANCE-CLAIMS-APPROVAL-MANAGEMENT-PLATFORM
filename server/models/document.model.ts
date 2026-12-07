import { Schema, model, type InferSchemaType } from "mongoose";

const documentSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    claimId: { type: Schema.Types.ObjectId, ref: "Claim", required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    uploadedByName: { type: String, required: true },
    /** Required-document key (e.g. police_report) or the form field key it was uploaded for. */
    docType: { type: String, default: "other" },
    fieldKey: { type: String, default: null },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    sha256: { type: String, required: true },
    status: { type: String, enum: ["pending", "verified", "rejected"], default: "pending" },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    verifiedByName: { type: String, default: null },
    verifiedAt: { type: Date, default: null },
    comments: {
      type: [
        new Schema(
          { userId: Schema.Types.ObjectId, name: String, role: String, text: String, at: { type: Date, default: Date.now } },
          { _id: true },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);

documentSchema.index({ organizationId: 1, claimId: 1 });

export type DocumentDoc = InferSchemaType<typeof documentSchema>;
export const ClaimDocument = model("ClaimDocument", documentSchema);
