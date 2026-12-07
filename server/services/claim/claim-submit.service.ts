import type { AuthUser } from "../../middlewares/auth.middleware";
import type { ClaimHydrated } from "../../models/claim.model";
import { ClaimDocument } from "../../models/document.model";
import { Policy } from "../../models/policy.model";
import { Product } from "../../models/product.model";
import { Rule } from "../../models/rule.model";
import { Workflow, WorkflowVersion } from "../../models/workflow.model";
import { describeGroup, evaluateGroup } from "../../../shared/conditions";
import { validateSubmission } from "../../../shared/form-engine";
import { evaluateRules } from "../../../shared/rule-engine";
import type { BusinessRuleDefinition, ConditionGroup, Priority, WorkflowDefinition } from "../../../shared/types";
import { resolveNextStage, stageDueDate } from "../../../shared/workflow-engine";
import { conflict, notFound, unprocessable } from "../../utils/http-error";
import { diffObjects, recordAudit } from "../audit.service";
import { emitWebhook, notifyRole, notifyUsers } from "../notification.service";
import { claimContext, loadClaimForUser, pinnedFormSchema, pinnedWorkflow } from "./claim-context";
import { applyResolution } from "./claim-workflow.service";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Runs the organization's active rules that apply to this product. */
async function runBusinessRules(claim: ClaimHydrated) {
  const rules = await Rule.find({
    organizationId: claim.organizationId,
    isActive: true,
    $or: [{ productIds: { $size: 0 } }, { productIds: claim.productId }],
  }).lean();
  const definitions: BusinessRuleDefinition[] = rules.map((r) => ({
    id: String(r._id),
    name: r.name,
    condition: r.condition as ConditionGroup,
    actions: r.actions as BusinessRuleDefinition["actions"],
    order: r.order,
    stopProcessing: r.stopProcessing,
  }));
  return evaluateRules(definitions, claimContext(claim));
}

/** Product + policy level checks: coverage, policy period, claim window, configured eligibility rules. */
async function checkEligibility(claim: ClaimHydrated, amount: number) {
  const [product, policy] = await Promise.all([
    Product.findOne({ _id: claim.productId, organizationId: claim.organizationId }).lean(),
    Policy.findOne({ _id: claim.policyId, organizationId: claim.organizationId }).lean(),
  ]);
  if (!product || !policy) throw notFound("Policy");

  const errors: string[] = [];
  const maxPayable = Math.max(0, Math.min(product.coverageLimit, policy.sumInsured) - (product.deductible ?? 0));
  if (amount <= 0) errors.push("Claim amount must be greater than zero");
  if (amount > Math.min(product.coverageLimit, policy.sumInsured)) {
    errors.push(`Claim amount exceeds the coverage limit of ${Math.min(product.coverageLimit, policy.sumInsured).toLocaleString("en-IN")}`);
  }

  const data = (claim.data ?? {}) as Record<string, unknown>;
  const incident = typeof data.incident_date === "string" ? new Date(data.incident_date) : null;
  if (incident && !Number.isNaN(incident.getTime())) {
    if (incident < policy.startDate || incident > policy.endDate) errors.push("Incident date is outside the policy period");
    const ageDays = (Date.now() - incident.getTime()) / DAY_MS;
    if (ageDays > product.claimWindowDays) errors.push(`Claims must be filed within ${product.claimWindowDays} days of the incident`);
  }

  if (product.eligibilityRules && (product.eligibilityRules as ConditionGroup).conditions?.length) {
    const context = {
      amount,
      data,
      policy: { sumInsured: policy.sumInsured, daysActive: Math.floor((Date.now() - policy.startDate.getTime()) / DAY_MS) },
    };
    if (!evaluateGroup(product.eligibilityRules as ConditionGroup, context)) {
      errors.push(`Not eligible under product rules: ${describeGroup(product.eligibilityRules as ConditionGroup)}`);
    }
  }

  if (errors.length) throw unprocessable("Claim is not eligible for this policy", errors);
  return { maxPayable, incident };
}

async function missingDocuments(claim: ClaimHydrated, keys: string[]): Promise<string[]> {
  if (!keys.length) return [];
  const docs = await ClaimDocument.find({ organizationId: claim.organizationId, claimId: claim._id, docType: { $in: keys }, status: { $ne: "rejected" } })
    .select("docType")
    .lean();
  return keys.filter((k) => !docs.some((d) => d.docType === k));
}

/**
 * Submits a draft (first submission) or a response to an information request.
 * Validation always runs against the claim's PINNED form version, on the server.
 */
export async function submitClaim(user: AuthUser, claimId: string, input: { data?: Record<string, unknown> }) {
  const claim = await loadClaimForUser(user, claimId);
  if (String(claim.customerId) !== user.id) throw notFound("Claim");
  if (!["draft", "info_requested"].includes(claim.status)) throw conflict(`A claim in status "${claim.status}" cannot be submitted`);
  const isResubmission = claim.status === "info_requested";

  // 1. Authoritative form validation (same engine as the browser, but the server's result wins)
  const schema = await pinnedFormSchema(claim);
  const result = validateSubmission(schema, input.data ?? ((claim.data ?? {}) as Record<string, unknown>));
  if (!result.valid) throw unprocessable("Please fix the highlighted fields", result.errors);
  if (result.claimAmount === null) throw unprocessable("The claim form does not define a claim amount field");

  // 2. Uploaded file references must belong to THIS claim
  if (result.fileIds.length) {
    const owned = await ClaimDocument.countDocuments({ _id: { $in: result.fileIds }, claimId: claim._id, organizationId: claim.organizationId });
    if (owned !== new Set(result.fileIds).size) throw unprocessable("One or more attached files do not belong to this claim");
  }

  const changes = diffObjects((claim.data ?? {}) as Record<string, unknown>, result.data);
  claim.data = result.data;
  claim.markModified("data");
  claim.amountRequested = result.claimAmount;

  // 3. Eligibility (coverage, policy period, claim window, product rules)
  const { maxPayable, incident } = await checkEligibility(claim, result.claimAmount);
  claim.maxPayable = maxPayable;
  claim.incidentDate = incident;

  // 4. Mandatory product documents must be uploaded before the first submission
  const productDocs = claim.requiredDocuments.filter((d) => d.mandatory && d.source === "product").map((d) => d.key);
  const missingProductDocs = await missingDocuments(claim, productDocs);
  if (missingProductDocs.length) throw unprocessable(`Upload the required documents: ${missingProductDocs.join(", ")}`);

  // 5. Business rules (senior approval, extra documents, priority...)
  const outcome = await runBusinessRules(claim);
  claim.flags = { ...outcome.flags };
  claim.markModified("flags");
  claim.priority = (outcome.priority ?? claim.priority ?? "normal") as Priority;
  claim.ruleResults = { matched: outcome.matched.map((m) => ({ name: m.name, reason: m.reason })), notes: outcome.notes } as ClaimHydrated["ruleResults"];
  for (const doc of outcome.requestedDocuments) {
    if (!claim.requiredDocuments.some((d) => d.key === doc.key)) claim.requiredDocuments.push({ key: doc.key, label: doc.label, source: "rule", mandatory: true });
  }

  const now = new Date();
  if (isResubmission) return resubmit(user, claim, changes, now);

  // 6. Pin the workflow version that is published RIGHT NOW. Later publishes never affect this claim.
  const product = await Product.findOne({ _id: claim.productId, organizationId: claim.organizationId }).lean();
  const workflow = product?.workflowId ? await Workflow.findOne({ _id: product.workflowId, organizationId: claim.organizationId }).lean() : null;
  if (!workflow?.latestVersionId) throw unprocessable("No published approval workflow is configured for this product");
  const workflowVersion = await WorkflowVersion.findById(workflow.latestVersionId).lean();
  if (!workflowVersion) throw unprocessable("No published approval workflow is configured for this product");

  claim.workflowId = workflow._id;
  claim.workflowVersionId = workflowVersion._id;
  claim.workflowVersion = workflowVersion.version;
  claim.submittedAt = now;
  claim.status = "submitted";

  await recordAudit({
    organizationId: claim.organizationId,
    actor: user,
    entityType: "claim",
    entityId: claim._id,
    claimId: claim._id,
    action: "claim.submitted",
    summary: `Submitted for ${claim.currency} ${claim.amountRequested} (form v${claim.formVersion}, workflow v${workflowVersion.version})`,
    changes: [{ field: "status", from: "draft", to: "submitted" }, ...changes],
    meta: { rulesMatched: outcome.matched.map((m) => m.name), flags: outcome.flags },
  });
  await emitWebhook(claim.organizationId, "claim.submitted", { claimNumber: claim.claimNumber, amount: claim.amountRequested, product: claim.product?.code });

  const definition = workflowVersion.definition as WorkflowDefinition;
  await applyResolution(claim, definition, -1, resolveNextStage(definition, -1, claimContext(claim)), null);

  // 7. Rule-requested documents that are not uploaded yet put the claim straight into "info requested".
  const missingRuleDocs = await missingDocuments(claim, outcome.requestedDocuments.map((d) => d.key));
  if (missingRuleDocs.length && claim.currentStage) {
    claim.status = "info_requested";
    claim.infoRequest = {
      message: `Additional documents required by policy rules: ${outcome.requestedDocuments.filter((d) => missingRuleDocs.includes(d.key)).map((d) => `${d.label} (${d.ruleName})`).join(", ")}`,
      documents: missingRuleDocs,
      requestedByName: "Rule engine",
      requestedAt: now,
      respondedAt: null,
    } as unknown as ClaimHydrated["infoRequest"];
    await claim.save();
    await notifyUsers([claim.customerId], { organizationId: claim.organizationId, type: "info_requested", title: `Documents needed for ${claim.claimNumber}`, message: claim.infoRequest!.message!, claimId: claim._id });
  }
  return claim;
}

/** Customer answered an information request: the claim returns to the SAME stage with a fresh SLA. */
async function resubmit(user: AuthUser, claim: ClaimHydrated, changes: ReturnType<typeof diffObjects>, now: Date) {
  const pendingDocs = await missingDocuments(claim, claim.requiredDocuments.filter((d) => d.mandatory).map((d) => d.key));
  if (pendingDocs.length) throw unprocessable(`Upload the requested documents: ${pendingDocs.join(", ")}`);
  if (!claim.currentStage) throw conflict("Claim has no active workflow stage");

  const definition = await pinnedWorkflow(claim);
  const stage = definition.stages[claim.currentStage.index];
  claim.status = stage.type === "review" ? "under_review" : "pending_approval";
  claim.currentStage.enteredAt = now;
  claim.currentStage.dueAt = stageDueDate(stage, now);
  if (claim.infoRequest) claim.infoRequest.respondedAt = now;
  claim.markModified("currentStage");
  await claim.save();

  await recordAudit({
    organizationId: claim.organizationId,
    actor: user,
    entityType: "claim",
    entityId: claim._id,
    claimId: claim._id,
    action: "claim.info_provided",
    summary: `Customer responded to information request; back at "${stage.name}"`,
    changes,
  });
  await notifyRole(claim.organizationId, stage.assigneeRole, {
    type: "info_provided",
    title: `${claim.claimNumber}: customer provided information`,
    message: `Claim is back in "${stage.name}"`,
    claimId: claim._id,
  });
  return claim;
}
