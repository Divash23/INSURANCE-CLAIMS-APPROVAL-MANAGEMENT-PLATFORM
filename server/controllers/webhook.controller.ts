import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser, tenantId } from "../middlewares/auth.middleware";
import { Webhook, WebhookDelivery } from "../models/webhook.model";
import { recordAudit } from "../services/audit.service";
import { notFound } from "../utils/http-error";
import { created, ok } from "../utils/response";
import type { webhookBody } from "../validations/insight.validation";

export async function listWebhooks(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const [hooks, deliveries] = await Promise.all([
    Webhook.find({ organizationId }).sort({ createdAt: -1 }).lean(),
    WebhookDelivery.find({ organizationId }).sort({ createdAt: -1 }).limit(25).lean(),
  ]);
  return ok(res, { hooks, deliveries });
}

export async function createWebhook(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const secret = `whsec_${randomBytes(18).toString("hex")}`;
  const hook = await Webhook.create({ ...(req.body as z.infer<typeof webhookBody>), organizationId, secret });
  await recordAudit({ organizationId, actor: authUser(req), entityType: "webhook", entityId: hook._id, action: "webhook.created", summary: `Webhook ${hook.url} created` });
  // The signing secret is shown exactly once, like real providers do.
  return created(res, { ...hook.toObject(), secret }, "Webhook created");
}

export async function deleteWebhook(req: Request, res: Response) {
  const organizationId = tenantId(req);
  const hook = await Webhook.findOneAndDelete({ _id: req.params.id, organizationId });
  if (!hook) throw notFound("Webhook");
  await recordAudit({ organizationId, actor: authUser(req), entityType: "webhook", entityId: hook._id, action: "webhook.deleted", summary: `Webhook ${hook.url} deleted` });
  return ok(res, null, "Webhook deleted");
}
