import { z } from "zod";
import {
  FIELD_TYPES,
  OPERATORS,
  PRIORITIES,
  STAFF_ROLES,
  type Condition,
  type ConditionGroup,
  type FormField,
} from "./types";

/**
 * Zod schemas for the JSON definitions admins configure. They check SHAPE;
 * analyzeFormSchema / analyzeWorkflow check MEANING (references, cycles, routing).
 */

const primitive = z.union([z.string().max(200), z.number(), z.boolean()]);

export const conditionSchema: z.ZodType<Condition> = z.object({
  field: z.string().min(1).max(100),
  operator: z.enum(OPERATORS),
  value: z.union([primitive, z.array(primitive).max(50)]).optional(),
});

export const conditionGroupSchema: z.ZodType<ConditionGroup> = z.lazy(() =>
  z.object({
    combinator: z.enum(["and", "or"]),
    conditions: z.array(z.union([conditionSchema, conditionGroupSchema])).max(20),
  }),
);

const fieldValidationSchema = z
  .object({
    min: z.number().optional(),
    max: z.number().optional(),
    integer: z.boolean().optional(),
    minLength: z.number().int().min(0).optional(),
    maxLength: z.number().int().min(1).max(5000).optional(),
    pattern: z.string().max(200).optional(),
    patternMessage: z.string().max(200).optional(),
    minDate: z.string().max(20).optional(),
    maxDate: z.string().max(20).optional(),
    minSelected: z.number().int().min(0).optional(),
    maxSelected: z.number().int().min(1).optional(),
    maxFiles: z.number().int().min(1).max(20).optional(),
    allowedFileTypes: z.array(z.string().max(100)).max(20).optional(),
    maxFileSizeMB: z.number().min(0.1).max(50).optional(),
  })
  .strict();

export const formFieldSchema: z.ZodType<FormField> = z.lazy(() =>
  z.object({
    id: z.string().min(1).max(64),
    key: z.string().min(1).max(64),
    label: z.string().min(1).max(200),
    type: z.enum(FIELD_TYPES),
    helpText: z.string().max(500).optional(),
    placeholder: z.string().max(200).optional(),
    required: z.boolean().optional(),
    requiredWhen: conditionGroupSchema.optional(),
    visibleWhen: conditionGroupSchema.optional(),
    options: z.array(z.object({ label: z.string().min(1).max(200), value: z.string().min(1).max(100) })).max(100).optional(),
    validation: fieldValidationSchema.optional(),
    formula: z.string().max(500).optional(),
    fields: z.array(formFieldSchema).max(30).optional(),
    minItems: z.number().int().min(0).max(100).optional(),
    maxItems: z.number().int().min(1).max(100).optional(),
    isClaimAmount: z.boolean().optional(),
  }),
);

export const formSchemaSchema = z.object({
  sections: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        title: z.string().min(1).max(200),
        description: z.string().max(1000).optional(),
        visibleWhen: conditionGroupSchema.optional(),
        fields: z.array(formFieldSchema).max(100),
      }),
    )
    .max(20),
});

export const workflowStageSchema = z.object({
  key: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  type: z.enum(["review", "approval"]),
  assigneeRole: z.enum(STAFF_ROLES),
  requiredApprovals: z.number().int().min(1).max(5),
  entryCondition: conditionGroupSchema.optional(),
  autoRejectWhen: conditionGroupSchema.optional(),
  autoRejectReason: z.string().max(300).optional(),
  slaHours: z.number().min(1).max(24 * 60),
  escalateToRole: z.enum(STAFF_ROLES).optional(),
  requireVerifiedDocuments: z.boolean().optional(),
  allowRequestInfo: z.boolean(),
});

export const workflowDefinitionSchema = z.object({
  stages: z.array(workflowStageSchema).min(1).max(12),
});

export const ruleActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("require_senior_approval") }),
  z.object({
    type: z.literal("request_documents"),
    documents: z.array(z.object({ key: z.string().regex(/^[a-z][a-z0-9_]*$/), label: z.string().min(1).max(120) })).min(1).max(10),
  }),
  z.object({ type: z.literal("set_flag"), flag: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/).max(50), value: primitive }),
  z.object({ type: z.literal("set_priority"), priority: z.enum(PRIORITIES) }),
  z.object({ type: z.literal("add_note"), message: z.string().min(1).max(300) }),
]);
