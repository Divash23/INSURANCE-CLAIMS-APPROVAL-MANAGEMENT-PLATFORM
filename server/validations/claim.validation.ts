import { z } from "zod";
import { CLAIM_STATUSES, INSURANCE_TYPES, PRIORITIES } from "../../shared/types";
import { booleanQuery, csvList, dateString, objectId, pageQuery } from "./common.validation";

export const listClaimsQuery = z.object({
  ...pageQuery,
  status: csvList(z.enum(CLAIM_STATUSES)),
  insuranceType: z.enum(INSURANCE_TYPES).optional(),
  productId: objectId.optional(),
  priority: z.enum(PRIORITIES).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  minAmount: z.coerce.number().min(0).optional(),
  maxAmount: z.coerce.number().min(0).optional(),
  /** Only claims whose current stage is assigned to the caller's role ("My queue"). */
  mine: booleanQuery,
  overdue: booleanQuery,
});

export const createClaimBody = z.object({
  policyId: objectId,
  title: z.string().trim().max(150).optional(),
});

export const updateClaimBody = z.object({
  title: z.string().trim().max(150).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

export const submitClaimBody = z.object({
  data: z.record(z.string(), z.unknown()).optional(),
});

export const claimActionBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), comment: z.string().trim().max(1000).optional(), approvedAmount: z.number().min(0).optional() }),
  z.object({ action: z.literal("reject"), comment: z.string().trim().min(5, "Give a rejection reason (min 5 chars)").max(1000) }),
  z.object({
    action: z.literal("request_info"),
    comment: z.string().trim().min(5, "Explain what is needed (min 5 chars)").max(1000),
    documents: z.array(z.string().regex(/^[a-z][a-z0-9_]*$/)).max(10).optional(),
  }),
]);

export const withdrawBody = z.object({ reason: z.string().trim().min(3).max(500) });
