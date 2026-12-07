import { Schema, model, type InferSchemaType } from "mongoose";

const ruleSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    /** Empty = applies to every product of the organization. */
    productIds: [{ type: Schema.Types.ObjectId, ref: "Product" }],
    condition: { type: Schema.Types.Mixed, required: true },
    actions: { type: Schema.Types.Mixed, required: true },
    order: { type: Number, default: 100 },
    stopProcessing: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type RuleDoc = InferSchemaType<typeof ruleSchema>;
export const Rule = model("Rule", ruleSchema);
