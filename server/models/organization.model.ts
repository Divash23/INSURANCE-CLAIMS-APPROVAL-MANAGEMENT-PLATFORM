import { Schema, model, type InferSchemaType } from "mongoose";

const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    industry: { type: String, default: "Insurance" },
    currency: { type: String, default: "INR" },
    defaultSlaHours: { type: Number, default: 72 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type OrganizationDoc = InferSchemaType<typeof organizationSchema>;
export const Organization = model("Organization", organizationSchema);
