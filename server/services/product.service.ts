import type { Types } from "mongoose";
import { Form } from "../models/form.model";
import { Workflow } from "../models/workflow.model";
import { notFound } from "../utils/http-error";

/** A product may only link forms/workflows of its OWN organization. */
export async function analyzeWorkflowRefs(organizationId: Types.ObjectId, formId?: string | null, workflowId?: string | null) {
  if (formId && !(await Form.exists({ _id: formId, organizationId }))) throw notFound("Form");
  if (workflowId && !(await Workflow.exists({ _id: workflowId, organizationId }))) throw notFound("Workflow");
}
