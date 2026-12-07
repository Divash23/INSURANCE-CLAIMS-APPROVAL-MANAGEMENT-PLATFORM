import { z } from "zod";
import { workflowDefinitionSchema } from "../../shared/schemas";
import { INSURANCE_TYPES } from "../../shared/types";
import { pageQuery } from "./common.validation";

export const listWorkflowsQuery = z.object({ ...pageQuery });

export const createWorkflowBody = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(""),
  draftDefinition: workflowDefinitionSchema,
});

export const updateWorkflowBody = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  draftDefinition: workflowDefinitionSchema.optional(),
});

export const simulateWorkflowBody = z.object({
  amount: z.number().min(0),
  insuranceType: z.enum(INSURANCE_TYPES),
  productCode: z.string().max(20).default(""),
  priority: z.string().max(20).default("normal"),
  data: z.record(z.string(), z.unknown()).default({}),
  flags: z.record(z.string(), z.unknown()).default({}),
  /** Simulate the draft (default) or the published version. */
  source: z.enum(["draft", "published"]).default("draft"),
});
