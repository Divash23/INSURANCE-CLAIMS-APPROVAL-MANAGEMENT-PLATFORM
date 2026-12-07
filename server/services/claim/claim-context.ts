import { Types } from "mongoose";
import type { AuthUser } from "../../middlewares/auth.middleware";
import { Claim, type ClaimHydrated } from "../../models/claim.model";
import { FormVersion } from "../../models/form.model";
import { WorkflowVersion } from "../../models/workflow.model";
import type { FormSchema, WorkflowDefinition } from "../../../shared/types";
import type { ClaimContext } from "../../../shared/workflow-engine";
import { notFound } from "../../utils/http-error";

/**
 * Loads a claim the caller is allowed to see. Cross-tenant and not-owned claims return 404
 * (not 403) so the API never confirms that another organization's claim exists.
 */
export async function loadClaimForUser(user: AuthUser, claimId: string): Promise<ClaimHydrated> {
  if (!user.organizationId || !Types.ObjectId.isValid(claimId)) throw notFound("Claim");
  const filter: Record<string, unknown> = { _id: claimId, organizationId: user.organizationId };
  if (user.role === "customer") filter.customerId = user.id;
  const claim = await Claim.findOne(filter);
  if (!claim) throw notFound("Claim");
  return claim;
}

/** The exact form definition the claim was created under (immutable version). */
export async function pinnedFormSchema(claim: ClaimHydrated): Promise<FormSchema> {
  const version = await FormVersion.findOne({ _id: claim.formVersionId, organizationId: claim.organizationId }).lean();
  if (!version) throw notFound("Form version");
  return version.definition as FormSchema;
}

/** The exact workflow definition the claim was submitted under (immutable version). */
export async function pinnedWorkflow(claim: ClaimHydrated): Promise<WorkflowDefinition> {
  const version = await WorkflowVersion.findOne({ _id: claim.workflowVersionId, organizationId: claim.organizationId }).lean();
  if (!version) throw notFound("Workflow version");
  return version.definition as WorkflowDefinition;
}

/** Facts that rules and workflow conditions can read. */
export function claimContext(claim: ClaimHydrated): ClaimContext {
  return {
    amount: claim.amountRequested ?? 0,
    insuranceType: claim.product?.type ?? "other",
    productCode: claim.product?.code ?? "",
    priority: claim.priority ?? "normal",
    data: (claim.data ?? {}) as Record<string, unknown>,
    flags: (claim.flags ?? {}) as Record<string, unknown>,
  };
}

export function hoursBetween(from: Date, to: Date): number {
  return Math.round(((to.getTime() - from.getTime()) / 36e5) * 10) / 10;
}
