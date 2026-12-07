import type { AuthUser } from "../../middlewares/auth.middleware";
import { Claim } from "../../models/claim.model";
import { nextSequence } from "../../models/counter.model";
import { Form, FormVersion } from "../../models/form.model";
import { Organization } from "../../models/organization.model";
import { Policy } from "../../models/policy.model";
import { Product } from "../../models/product.model";
import { sanitizeDraft } from "../../../shared/form-engine";
import type { FormSchema } from "../../../shared/types";
import { conflict, notFound, unprocessable } from "../../utils/http-error";
import { diffObjects, recordAudit } from "../audit.service";
import { loadClaimForUser, pinnedFormSchema } from "./claim-context";

const EDITABLE_STATUSES = ["draft", "info_requested"];

export async function generateClaimNumber(organizationId: string, date = new Date()): Promise<string> {
  const seq = await nextSequence(`claim:${organizationId}`);
  return `CLM-${date.getFullYear()}-${String(seq).padStart(5, "0")}`;
}

/**
 * Creates a draft claim against one of the customer's policies. The CURRENT published form
 * version is pinned here, so the customer keeps filling the exact form they started with even if
 * an admin publishes a new version meanwhile.
 */
export async function createDraft(user: AuthUser, policyId: string, title?: string) {
  const policy = await Policy.findOne({ _id: policyId, organizationId: user.organizationId, customerId: user.id }).lean();
  if (!policy) throw notFound("Policy");
  if (policy.status !== "active" || policy.endDate < new Date()) throw unprocessable("This policy is not active");

  const product = await Product.findOne({ _id: policy.productId, organizationId: user.organizationId }).lean();
  if (!product || !product.isActive) throw unprocessable("This insurance product is not accepting claims");
  if (!product.formId || !product.workflowId) throw unprocessable("This product has no claim form or workflow configured yet");

  const form = await Form.findOne({ _id: product.formId, organizationId: user.organizationId }).lean();
  if (!form?.latestVersionId) throw unprocessable("The claim form for this product has not been published yet");
  const formVersion = await FormVersion.findById(form.latestVersionId).lean();
  if (!formVersion) throw unprocessable("The claim form for this product has not been published yet");

  const org = await Organization.findById(user.organizationId).lean();

  const claim = await Claim.create({
    organizationId: user.organizationId,
    claimNumber: await generateClaimNumber(user.organizationId!),
    productId: product._id,
    product: { name: product.name, code: product.code, type: product.type },
    policyId: policy._id,
    policyNumber: policy.policyNumber,
    customerId: user.id,
    customerName: user.name,
    formId: form._id,
    formVersionId: formVersion._id,
    formVersion: formVersion.version,
    title: title ?? `${product.name} claim`,
    currency: org?.currency ?? "INR",
    status: "draft",
    requiredDocuments: product.requiredDocuments.map((d) => ({ key: d.key, label: d.label, mandatory: d.mandatory, source: "product" })),
  });

  await recordAudit({
    organizationId: user.organizationId,
    actor: user,
    entityType: "claim",
    entityId: claim._id,
    claimId: claim._id,
    action: "claim.draft_created",
    summary: `Draft ${claim.claimNumber} created on form v${formVersion.version}`,
    meta: { formVersion: formVersion.version },
  });
  return claim;
}

/**
 * Saves answers on a draft (or while additional information is requested). Hidden-branch answers
 * are stripped and calculated fields recomputed on the server. Every field change is audited.
 */
export async function updateDraft(user: AuthUser, claimId: string, input: { data?: Record<string, unknown>; title?: string }) {
  const claim = await loadClaimForUser(user, claimId);
  if (String(claim.customerId) !== user.id) throw notFound("Claim");
  if (!EDITABLE_STATUSES.includes(claim.status)) throw conflict(`A claim in status "${claim.status}" can no longer be edited`);

  const schema: FormSchema = await pinnedFormSchema(claim);
  const before = (claim.data ?? {}) as Record<string, unknown>;
  const after = input.data ? sanitizeDraft(schema, input.data) : before;
  const changes = diffObjects(before, after);

  claim.data = after;
  claim.markModified("data");
  if (input.title !== undefined) claim.title = input.title;
  await claim.save();

  if (changes.length) {
    await recordAudit({
      organizationId: claim.organizationId,
      actor: user,
      entityType: "claim",
      entityId: claim._id,
      claimId: claim._id,
      action: "claim.fields_updated",
      summary: `${changes.length} field(s) updated`,
      changes,
    });
  }
  return claim;
}

export async function withdrawClaim(user: AuthUser, claimId: string, reason: string) {
  const claim = await loadClaimForUser(user, claimId);
  if (String(claim.customerId) !== user.id) throw notFound("Claim");
  if (["approved", "rejected", "withdrawn"].includes(claim.status)) throw conflict("This claim is already closed");

  const previous = claim.status;
  claim.status = "withdrawn";
  claim.decisionReason = reason;
  claim.decidedAt = new Date();
  claim.currentStage = null;
  await claim.save();

  await recordAudit({
    organizationId: claim.organizationId,
    actor: user,
    entityType: "claim",
    entityId: claim._id,
    claimId: claim._id,
    action: "claim.withdrawn",
    summary: `Claim withdrawn by customer`,
    changes: [{ field: "status", from: previous, to: "withdrawn" }],
    meta: { reason },
  });
  return claim;
}
