import type { Types } from "mongoose";
import type { AuthUser } from "../middlewares/auth.middleware";
import { Claim } from "../models/claim.model";
import { Form, FormVersion } from "../models/form.model";
import { Workflow, WorkflowVersion } from "../models/workflow.model";
import { analyzeFormSchema } from "../../shared/form-engine";
import type { FormSchema, WorkflowDefinition } from "../../shared/types";
import { analyzeWorkflow } from "../../shared/workflow-engine";
import { notFound, unprocessable } from "../utils/http-error";
import { recordAudit } from "./audit.service";

/**
 * Draft → Published versioning for forms and workflows.
 * Publishing copies the draft into a NEW immutable version document; nothing ever updates a
 * version after it is written. Claims reference version ids, which is what guarantees that
 * in-flight claims keep the exact definition they were submitted under.
 */

export async function publishForm(user: AuthUser, organizationId: Types.ObjectId, formId: string, changelog: string) {
  const form = await Form.findOne({ _id: formId, organizationId });
  if (!form) throw notFound("Form");
  const issues = analyzeFormSchema(form.draftSchema as FormSchema);
  if (issues.length) throw unprocessable("Fix the form before publishing", issues.map((i) => i.message));

  const version = await FormVersion.create({
    organizationId,
    formId: form._id,
    version: form.latestVersion + 1,
    definition: form.draftSchema,
    changelog,
    publishedBy: user.id,
  });
  form.latestVersion = version.version;
  form.latestVersionId = version._id;
  form.hasUnpublishedChanges = false;
  await form.save();

  await recordAudit({
    organizationId,
    actor: user,
    entityType: "form",
    entityId: form._id,
    action: "form.published",
    summary: `Published "${form.name}" v${version.version}`,
    meta: { version: version.version, changelog },
  });
  return version;
}

export async function publishWorkflow(user: AuthUser, organizationId: Types.ObjectId, workflowId: string, changelog: string) {
  const workflow = await Workflow.findOne({ _id: workflowId, organizationId });
  if (!workflow) throw notFound("Workflow");
  const issues = analyzeWorkflow(workflow.draftDefinition as WorkflowDefinition);
  if (issues.length) throw unprocessable("Fix the workflow before publishing", issues.map((i) => i.message));

  const version = await WorkflowVersion.create({
    organizationId,
    workflowId: workflow._id,
    version: workflow.latestVersion + 1,
    definition: workflow.draftDefinition,
    changelog,
    publishedBy: user.id,
  });
  workflow.latestVersion = version.version;
  workflow.latestVersionId = version._id;
  workflow.hasUnpublishedChanges = false;
  await workflow.save();

  await recordAudit({
    organizationId,
    actor: user,
    entityType: "workflow",
    entityId: workflow._id,
    action: "workflow.published",
    summary: `Published "${workflow.name}" v${version.version}`,
    meta: { version: version.version, changelog },
  });
  return version;
}

/** How many claims are pinned to each version — shown in the version history UI. */
export async function versionUsage(organizationId: Types.ObjectId, field: "formVersionId" | "workflowVersionId", ids: Types.ObjectId[]) {
  const rows = await Claim.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { organizationId, [field]: { $in: ids } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.count]));
}
