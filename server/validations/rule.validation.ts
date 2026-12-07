import { z } from "zod";
import { conditionGroupSchema, ruleActionSchema } from "../../shared/schemas";
import { INSURANCE_TYPES } from "../../shared/types";
import { objectId, pageQuery } from "./common.validation";

const ruleFields = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(""),
  productIds: z.array(objectId).max(50).default([]),
  condition: conditionGroupSchema,
  actions: z.array(ruleActionSchema).min(1).max(10),
  order: z.number().int().min(0).max(10000).default(100),
  stopProcessing: z.boolean().default(false),
  isActive: z.boolean().default(true),
};

export const createRuleBody = z.object(ruleFields);
export const updateRuleBody = z.object(ruleFields).partial();
export const listRulesQuery = z.object({ ...pageQuery });

export const testRulesBody = z.object({
  amount: z.number().min(0),
  insuranceType: z.enum(INSURANCE_TYPES),
  productCode: z.string().max(20).default(""),
  /** When given, only rules scoped to this product (or to all products) run — same as on submit. */
  productId: objectId.optional(),
  data: z.record(z.string(), z.unknown()).default({}),
});
