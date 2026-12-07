import type { Request, Response } from "express";
import type { z } from "zod";
import { authUser } from "../middlewares/auth.middleware";
import { query } from "../middlewares/validate.middleware";
import { Notification } from "../models/notification.model";
import { notFound } from "../utils/http-error";
import { buildPagination } from "../utils/pagination";
import { ok } from "../utils/response";
import type { notificationsQuery } from "../validations/insight.validation";

export async function listNotifications(req: Request, res: Response) {
  const user = authUser(req);
  const q = query<z.infer<typeof notificationsQuery>>(req);
  const filter: Record<string, unknown> = { userId: user.id };
  if (q.unread) filter.readAt = null;
  const [rows, total, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: user.id, readAt: null }),
  ]);
  return res.json({ success: true, data: rows, unread, pagination: buildPagination(q.page, q.limit, total) });
}

export async function markRead(req: Request, res: Response) {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, userId: authUser(req).id }, { readAt: new Date() }, { new: true });
  if (!n) throw notFound("Notification");
  return ok(res, n);
}

export async function markAllRead(req: Request, res: Response) {
  await Notification.updateMany({ userId: authUser(req).id, readAt: null }, { readAt: new Date() });
  return ok(res, null, "All notifications marked as read");
}
