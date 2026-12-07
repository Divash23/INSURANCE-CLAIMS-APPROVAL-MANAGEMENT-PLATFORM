import { Schema, model, type InferSchemaType } from "mongoose";

/** A customer's purchased policy — claims are always filed against a policy. */
const policySchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    policyNumber: { type: String, required: true },
    sumInsured: { type: Number, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ["active", "expired", "cancelled"], default: "active" },
  },
  { timestamps: true },
);

policySchema.index({ organizationId: 1, policyNumber: 1 }, { unique: true });
policySchema.index({ organizationId: 1, customerId: 1 });

export type PolicyDoc = InferSchemaType<typeof policySchema>;
export const Policy = model("Policy", policySchema);
