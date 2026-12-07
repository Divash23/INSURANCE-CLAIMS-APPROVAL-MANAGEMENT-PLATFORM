import { z } from "zod";
import { CLAIM_STATUSES, INSURANCE_TYPES } from "../../shared/types";
import { csvList, dateString, objectId, pageQuery } from "./common.validation";

export const dashboardQuery = z.object({
  from: dateString.optional(),
  to: dateString.optional(),
  insuranceType: z.enum(INSURANCE_TYPES).optional(),
  status: csvList(z.enum(CLAIM_STATUSES)),
  organizationId: objectId.optional(),
});

export const reportsQuery = dashboardQuery.extend({
  groupBy: z.enum(["day", "week", "month"]).default("week"),
});

export const auditQuery = z.object({
  ...pageQuery,
  entityType: z.string().max(30).optional(),
  action: z.string().max(60).optional(),
  claimId: objectId.optional(),
  organizationId: objectId.optional(),
});

export const notificationsQuery = z.object({ ...pageQuery, unread: z.preprocess((v) => v === "true", z.boolean()).optional() });

export const webhookBody = z.object({
  url: z.string().trim().url().max(500),
  events: z.array(z.enum(["claim.submitted", "claim.approved", "claim.rejected", "claim.info_requested", "claim.escalated"])).min(1),
  isActive: z.boolean().default(true),
});
