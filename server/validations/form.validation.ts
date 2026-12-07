import { z } from "zod";
import { formSchemaSchema } from "../../shared/schemas";
import { INSURANCE_TYPES } from "../../shared/types";
import { booleanQuery, objectId, pageQuery } from "./common.validation";

export const listFormsQuery = z.object({ ...pageQuery, isTemplate: booleanQuery, insuranceType: z.enum(INSURANCE_TYPES).optional() });

export const createFormBody = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(""),
  insuranceType: z.enum(INSURANCE_TYPES).default("other"),
  draftSchema: formSchemaSchema.default({ sections: [] }),
  isTemplate: z.boolean().default(false),
  /** Start from a reusable template instead of a blank form. */
  templateId: objectId.optional(),
});

export const updateFormBody = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  insuranceType: z.enum(INSURANCE_TYPES).optional(),
  draftSchema: formSchemaSchema.optional(),
  isTemplate: z.boolean().optional(),
});

export const publishBody = z.object({ changelog: z.string().trim().max(500).default("") });

export const versionParams = z.object({ id: objectId, version: z.coerce.number().int().min(1) });

export const previewSubmissionBody = z.object({ data: z.record(z.string(), z.unknown()).default({}) });
