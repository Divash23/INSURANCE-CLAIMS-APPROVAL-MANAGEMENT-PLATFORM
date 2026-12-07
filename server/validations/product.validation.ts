import { z } from "zod";
import { conditionGroupSchema } from "../../shared/schemas";
import { INSURANCE_TYPES } from "../../shared/types";
import { booleanQuery, objectId, pageQuery } from "./common.validation";

const requiredDocument = z.object({
  key: z.string().trim().regex(/^[a-z][a-z0-9_]*$/, "Use snake_case"),
  label: z.string().trim().min(1).max(120),
  description: z.string().trim().max(300).default(""),
  mandatory: z.boolean().default(true),
});

const productFields = {
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,20}$/, "Use letters, numbers and dashes"),
  type: z.enum(INSURANCE_TYPES),
  description: z.string().trim().max(1000).default(""),
  coverageLimit: z.number().min(0).max(1e10),
  deductible: z.number().min(0).max(1e9).default(0),
  claimWindowDays: z.number().int().min(1).max(3650).default(90),
  eligibilityRules: conditionGroupSchema.nullable().optional(),
  requiredDocuments: z.array(requiredDocument).max(20).default([]),
  formId: objectId.nullable().optional(),
  workflowId: objectId.nullable().optional(),
  isActive: z.boolean().default(true),
};

export const createProductBody = z.object(productFields);
export const updateProductBody = z.object(productFields).partial();

export const listProductsQuery = z.object({
  ...pageQuery,
  type: z.enum(INSURANCE_TYPES).optional(),
  isActive: booleanQuery,
});
