import { Schema, model, type InferSchemaType } from "mongoose";

export const WEBHOOK_EVENTS = ["claim.submitted", "claim.approved", "claim.rejected", "claim.info_requested", "claim.escalated"] as const;

const webhookSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    url: { type: String, required: true },
    events: [{ type: String, enum: WEBHOOK_EVENTS }],
    secret: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type WebhookDoc = InferSchemaType<typeof webhookSchema>;
export const Webhook = model("Webhook", webhookSchema);

/** Deliveries are simulated (no outbound HTTP) but recorded exactly as a real sender would. */
const webhookDeliverySchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    webhookId: { type: Schema.Types.ObjectId, ref: "Webhook", required: true },
    event: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    signature: { type: String, required: true },
    status: { type: String, enum: ["simulated", "delivered", "failed"], default: "simulated" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

webhookDeliverySchema.index({ organizationId: 1, createdAt: -1 });

export const WebhookDelivery = model("WebhookDelivery", webhookDeliverySchema);
