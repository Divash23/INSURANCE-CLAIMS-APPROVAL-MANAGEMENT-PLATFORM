import { createHmac } from "node:crypto";
import { Types } from "mongoose";
import { Notification } from "../models/notification.model";
import { User } from "../models/user.model";
import { Webhook, WebhookDelivery } from "../models/webhook.model";
import type { Role } from "../../shared/types";

type Id = Types.ObjectId | string;

interface NotifyInput {
  organizationId: Id;
  type: "claim_assigned" | "claim_approved" | "claim_rejected" | "info_requested" | "claim_escalated" | "claim_submitted" | "document_reviewed" | "info_provided" | "policy_issued";
  title: string;
  message: string;
  claimId?: Id;
}

export async function notifyUsers(userIds: Id[], input: NotifyInput): Promise<void> {
  const unique = [...new Set(userIds.map(String))];
  if (!unique.length) return;
  try {
    await Notification.insertMany(
      unique.map((userId) => ({
        organizationId: input.organizationId,
        userId,
        type: input.type,
        title: input.title,
        message: input.message,
        claimId: input.claimId ?? null,
      })),
    );
  } catch (error) {
    console.error("[Notification] [Create] Error:", error);
  }
}

/** Notifies every active user of a role inside ONE organization (never cross-tenant). */
export async function notifyRole(organizationId: Id, role: Role, input: Omit<NotifyInput, "organizationId">, excludeUserId?: string): Promise<void> {
  const users = await User.find({ organizationId, role, isActive: true }).select("_id").lean();
  await notifyUsers(
    users.map((u) => u._id).filter((id) => String(id) !== excludeUserId),
    { ...input, organizationId },
  );
}

/**
 * Webhook integration (simulated). We build and sign the payload exactly as a real sender would
 * (HMAC-SHA256 over the body) and store the delivery; no outbound network call is made.
 */
export async function emitWebhook(organizationId: Id, event: string, payload: Record<string, unknown>): Promise<void> {
  try {
    const hooks = await Webhook.find({ organizationId, isActive: true, events: event }).select("+secret").lean();
    if (!hooks.length) return;
    const body = { event, occurredAt: new Date().toISOString(), data: payload };
    await WebhookDelivery.insertMany(
      hooks.map((hook) => ({
        organizationId,
        webhookId: hook._id,
        event,
        payload: body,
        signature: `sha256=${createHmac("sha256", hook.secret).update(JSON.stringify(body)).digest("hex")}`,
        status: "simulated",
      })),
    );
  } catch (error) {
    console.error("[Webhook] [Emit] Error:", error);
  }
}
