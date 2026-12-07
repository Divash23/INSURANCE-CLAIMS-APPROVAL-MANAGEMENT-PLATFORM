import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { fakerEN_IN as faker } from "@faker-js/faker";
import mongoose, { Types } from "mongoose";
import { env } from "../config/env";
import { AuditLog } from "../models/audit-log.model";
import { Claim } from "../models/claim.model";
import { Counter } from "../models/counter.model";
import { ClaimDocument } from "../models/document.model";
import { Form, FormVersion } from "../models/form.model";
import { Notification } from "../models/notification.model";
import { Organization } from "../models/organization.model";
import { Policy } from "../models/policy.model";
import { Product } from "../models/product.model";
import { Rule } from "../models/rule.model";
import { User } from "../models/user.model";
import { Webhook, WebhookDelivery } from "../models/webhook.model";
import { Workflow, WorkflowVersion } from "../models/workflow.model";
import { validateSubmission } from "../../shared/form-engine";
import { evaluateRules } from "../../shared/rule-engine";
import type { BusinessRuleDefinition, ClaimStatus, FormSchema, InsuranceType, StaffRole, WorkflowDefinition } from "../../shared/types";
import { resolveNextStage, type StageResolution } from "../../shared/workflow-engine";
import { healthData, propertyData, travelData, vehicleData } from "./data-generators";
import { FORM_BUILDERS, vehicleForm, vehicleWorkflow, WORKFLOW_BUILDERS } from "./definitions";

export const DEMO_PASSWORD = "Password@123";
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

type SeededType = "vehicle" | "property" | "travel" | "health";

const ORGS: Array<{ name: string; slug: string; products: Array<{ name: string; code: string; type: SeededType; coverageLimit: number; deductible: number; description: string }> }> = [
  {
    name: "Aarohan General Insurance",
    slug: "aarohan",
    products: [
      { name: "Motor Secure", code: "MOTOR", type: "vehicle", coverageLimit: 800000, deductible: 2500, description: "Comprehensive private car cover" },
      { name: "Home Shield", code: "HOME", type: "property", coverageLimit: 1500000, deductible: 5000, description: "Home building and contents cover" },
      { name: "Globe Trotter", code: "TRAVEL", type: "travel", coverageLimit: 500000, deductible: 0, description: "International travel cover" },
    ],
  },
  {
    name: "Meridian Cover Ltd",
    slug: "meridian",
    products: [
      { name: "DriveSafe Motor", code: "DRIVE", type: "vehicle", coverageLimit: 600000, deductible: 2000, description: "Motor cover with roadside assistance" },
      { name: "CarePlus Health", code: "CARE", type: "health", coverageLimit: 1000000, deductible: 0, description: "Family floater health plan" },
    ],
  },
  {
    name: "Kestrel Mutual",
    slug: "kestrel",
    products: [
      { name: "Home Guard", code: "HGUARD", type: "property", coverageLimit: 1200000, deductible: 3000, description: "Contents and structure cover" },
      { name: "Voyager Travel", code: "VOYAGE", type: "travel", coverageLimit: 400000, deductible: 1000, description: "Single and multi-trip travel cover" },
    ],
  },
];

const PRODUCT_DOCS: Record<SeededType, Array<{ key: string; label: string; description: string }>> = {
  vehicle: [
    { key: "driving_licence", label: "Driving licence", description: "Licence of the driver at the time of the incident" },
    { key: "repair_estimate_doc", label: "Garage repair estimate", description: "Itemised estimate from an authorised garage" },
  ],
  property: [
    { key: "ownership_proof", label: "Ownership / rental agreement", description: "Sale deed or rent agreement" },
    { key: "loss_assessment", label: "Loss assessment photos", description: "Photos or video of the damage" },
  ],
  travel: [
    { key: "passport_copy", label: "Passport copy", description: "First and last page" },
    { key: "boarding_pass", label: "Boarding pass / tickets", description: "Proof of travel" },
  ],
  health: [
    { key: "discharge_summary", label: "Discharge summary", description: "Signed by the treating doctor" },
    { key: "hospital_invoice", label: "Final hospital invoice", description: "Itemised final bill" },
  ],
};

function rulesFor(type: SeededType[]): Array<Omit<BusinessRuleDefinition, "id"> & { description: string }> {
  const rules: Array<Omit<BusinessRuleDefinition, "id"> & { description: string }> = [
    {
      name: "High-value claim",
      description: "Large claims get high priority and a note for the assessor",
      order: 10,
      condition: { combinator: "and", conditions: [{ field: "amount", operator: "gt", value: 250000 }] },
      actions: [{ type: "set_priority", priority: "high" }, { type: "add_note", message: "High-value claim — check for duplicate claims in the last 12 months" }],
    },
  ];
  if (type.includes("vehicle")) {
    rules.push(
      {
        name: "Vehicle theft needs FIR copy & senior approval",
        description: "Thefts must be backed by a police FIR and approved by a senior",
        order: 20,
        condition: { combinator: "and", conditions: [{ field: "insuranceType", operator: "eq", value: "vehicle" }, { field: "data.incident_type", operator: "eq", value: "theft" }] },
        actions: [{ type: "request_documents", documents: [{ key: "fir_copy", label: "FIR copy" }] }, { type: "require_senior_approval" }],
      },
      {
        name: "Injury claims need medical report",
        description: "Collisions with injuries require a medical report",
        order: 30,
        condition: { combinator: "and", conditions: [{ field: "data.injuries_involved", operator: "eq", value: "yes" }] },
        actions: [{ type: "request_documents", documents: [{ key: "medical_report", label: "Medical report of injured persons" }] }],
      },
    );
  }
  if (type.includes("travel")) {
    rules.push(
      {
        name: "Baggage loss without PIR",
        description: "Ask for the airline Property Irregularity Report when it was not provided",
        order: 40,
        condition: { combinator: "and", conditions: [{ field: "data.claim_reason", operator: "eq", value: "baggage_loss" }, { field: "data.pir_number", operator: "is_empty" }] },
        actions: [{ type: "request_documents", documents: [{ key: "airline_pir", label: "Airline PIR document" }] }],
      },
      {
        name: "Medical emergency abroad is urgent",
        description: "Customers abroad need a fast decision",
        order: 50,
        condition: { combinator: "and", conditions: [{ field: "data.claim_reason", operator: "eq", value: "medical" }] },
        actions: [{ type: "set_priority", priority: "urgent" }],
      },
    );
  }
  if (type.includes("health")) {
    rules.push({
      name: "Major surgery needs senior approval",
      description: "Surgeries above ₹2,00,000 always go to a senior approver",
      order: 60,
      condition: { combinator: "and", conditions: [{ field: "data.treatment_type", operator: "eq", value: "surgery" }, { field: "amount", operator: "gt", value: 200000 }] },
      actions: [{ type: "require_senior_approval" }],
    });
  }
  if (type.includes("property")) {
    rules.push({
      name: "Jewellery loss needs purchase invoice",
      description: "Jewellery items must be backed by purchase invoices",
      order: 70,
      condition: { combinator: "and", conditions: [{ field: "insuranceType", operator: "eq", value: "property" }, { field: "data.cause", operator: "eq", value: "burglary" }] },
      actions: [{ type: "request_documents", documents: [{ key: "purchase_invoices", label: "Purchase invoices of stolen items" }] }],
    });
  }
  return rules;
}

const MINIMAL_PDF = (title: string) =>
  Buffer.from(
    `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 60>>stream\nBT /F1 12 Tf 20 60 Td (${title.replace(/[()\\]/g, "")} - DEMO) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`,
  );

interface Staff {
  _id: Types.ObjectId;
  name: string;
  role: StaffRole;
}

export async function seedDatabase(log: (msg: string) => void = console.log) {
  faker.seed(20261207);
  const now = new Date();

  // ---------- Reset ----------
  await Promise.all(
    [AuditLog, Claim, Counter, ClaimDocument, Form, FormVersion, Notification, Organization, Policy, Product, Rule, User, Webhook, WebhookDelivery, Workflow, WorkflowVersion].map((m) =>
      (m as unknown as mongoose.Model<unknown>).deleteMany({}),
    ),
  );
  const uploadDir = path.resolve(env.uploadDir);
  fs.mkdirSync(uploadDir, { recursive: true });
  for (const f of fs.readdirSync(uploadDir)) if (f !== ".gitkeep") fs.rmSync(path.join(uploadDir, f), { force: true });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  await User.create({ organizationId: null, name: "Platform Admin", email: "superadmin@claimflow.test", passwordHash, role: "super_admin", title: "Platform operations" });

  let totalClaims = 0;
  let userCount = 1;
  let formCount = 0;
  let workflowCount = 0;

  for (const [orgIndex, orgDef] of ORGS.entries()) {
    const org = await Organization.create({ name: orgDef.name, slug: orgDef.slug, currency: "INR", defaultSlaHours: 72 });
    const domain = `${orgDef.slug}.test`;
    const mk = (role: string, n: number, title: string) => ({ organizationId: org._id, name: faker.person.fullName(), email: `${role}${n}@${domain}`, passwordHash, role, title });
    const roleKey = { org_admin: "admin", claims_officer: "officer", reviewer: "reviewer", customer: "customer" } as const;
    const users = await User.insertMany([
      mk(roleKey.org_admin, 1, "Head of Claims"),
      mk(roleKey.claims_officer, 1, "Claims Officer"),
      mk(roleKey.claims_officer, 2, "Claims Officer"),
      mk(roleKey.reviewer, 1, "Senior Assessor"),
      mk(roleKey.reviewer, 2, "Assessor"),
      ...[1, 2, 3, 4].map((n) => mk(roleKey.customer, n, "Policyholder")),
    ].map((u, i) => ({ ...u, role: i === 0 ? "org_admin" : i < 3 ? "claims_officer" : i < 5 ? "reviewer" : "customer" })));
    userCount += users.length;
    const admin = users[0];
    const staffByRole = (role: StaffRole): Staff[] => users.filter((u) => u.role === role).map((u) => ({ _id: u._id, name: u.name, role }));
    const customers = users.filter((u) => u.role === "customer");

    // ---------- Products, forms, workflows (v1, and v2 for the flagship motor product) ----------
    const products = [];
    for (const p of orgDef.products) {
      const formSchema = FORM_BUILDERS[p.type](1);
      const form = await Form.create({ organizationId: org._id, name: `${p.name} claim form`, description: `Claim form for ${p.name}`, insuranceType: p.type, draftSchema: formSchema, hasUnpublishedChanges: false, updatedBy: admin._id });
      const fv1 = await FormVersion.create({ organizationId: org._id, formId: form._id, version: 1, definition: formSchema, changelog: "Initial version", publishedBy: admin._id, publishedAt: new Date(now.getTime() - 120 * DAY) });
      const wfDef = WORKFLOW_BUILDERS[p.type](1);
      const workflow = await Workflow.create({ organizationId: org._id, name: `${p.name} approval`, description: `Approval workflow for ${p.name}`, draftDefinition: wfDef, hasUnpublishedChanges: false, updatedBy: admin._id });
      const wv1 = await WorkflowVersion.create({ organizationId: org._id, workflowId: workflow._id, version: 1, definition: wfDef, changelog: "Initial version", publishedBy: admin._id, publishedAt: new Date(now.getTime() - 120 * DAY) });
      formCount++;
      workflowCount++;

      const versions = { forms: [fv1], workflows: [wv1] };
      // The "important engineering scenario": motor form + workflow were changed 30 days ago.
      if (orgIndex === 0 && p.type === "vehicle") {
        const fv2 = await FormVersion.create({ organizationId: org._id, formId: form._id, version: 2, definition: vehicleForm(2), changelog: "Added third-party details for collisions", publishedBy: admin._id, publishedAt: new Date(now.getTime() - 30 * DAY) });
        const wv2 = await WorkflowVersion.create({ organizationId: org._id, workflowId: workflow._id, version: 2, definition: vehicleWorkflow(2), changelog: "Parallel fraud check for thefts", publishedBy: admin._id, publishedAt: new Date(now.getTime() - 30 * DAY) });
        form.draftSchema = vehicleForm(2);
        workflow.draftDefinition = vehicleWorkflow(2);
        versions.forms.push(fv2);
        versions.workflows.push(wv2);
      }
      const latestForm = versions.forms[versions.forms.length - 1];
      const latestWf = versions.workflows[versions.workflows.length - 1];
      form.latestVersion = latestForm.version;
      form.latestVersionId = latestForm._id;
      workflow.latestVersion = latestWf.version;
      workflow.latestVersionId = latestWf._id;
      await Promise.all([form.save(), workflow.save()]);

      const product = await Product.create({
        organizationId: org._id,
        name: p.name,
        code: p.code,
        type: p.type,
        description: p.description,
        coverageLimit: p.coverageLimit,
        deductible: p.deductible,
        claimWindowDays: 90,
        eligibilityRules: p.type === "vehicle" ? { combinator: "and", conditions: [{ field: "data.vehicle_year", operator: "gte", value: 2005 }] } : p.type === "health" ? { combinator: "and", conditions: [{ field: "policy.daysActive", operator: "gte", value: 30 }] } : null,
        requiredDocuments: PRODUCT_DOCS[p.type].map((d) => ({ ...d, mandatory: true })),
        formId: form._id,
        workflowId: workflow._id,
      });
      products.push({ product, form, workflow, versions, type: p.type });
    }

    // A reusable template per organization (bonus: reusable form templates)
    const templateType = orgDef.products[0].type;
    await Form.create({ organizationId: org._id, name: `${templateType[0].toUpperCase()}${templateType.slice(1)} claim template`, description: "Starting point for new claim forms", insuranceType: templateType, draftSchema: FORM_BUILDERS[templateType](1), isTemplate: true, hasUnpublishedChanges: true, updatedBy: admin._id });
    formCount++;

    // ---------- Rules ----------
    const ruleDefs = rulesFor(orgDef.products.map((p) => p.type));
    const rules = await Rule.insertMany(ruleDefs.map((r) => ({ ...r, organizationId: org._id, productIds: [] })));
    const engineRules: BusinessRuleDefinition[] = rules.map((r) => ({ id: String(r._id), name: r.name, condition: r.condition, actions: r.actions, order: r.order }));

    // ---------- Policies ----------
    const policies = [];
    for (const customer of customers) {
      for (const { product } of products) {
        policies.push(
          await Policy.create({
            organizationId: org._id,
            customerId: customer._id,
            productId: product._id,
            policyNumber: `POL-${product.code}-${faker.string.numeric(6)}`,
            sumInsured: product.coverageLimit,
            startDate: new Date(now.getTime() - faker.number.int({ min: 200, max: 500 }) * DAY),
            endDate: new Date(now.getTime() + faker.number.int({ min: 60, max: 300 }) * DAY),
          }),
        );
      }
    }

    await Webhook.create({ organizationId: org._id, url: `https://hooks.${orgDef.slug}.example/claims`, events: ["claim.approved", "claim.rejected", "claim.escalated"], secret: `whsec_${randomBytes(12).toString("hex")}` });

    // ---------- Claims ----------
    const claimTarget = [48, 36, 36][orgIndex];
    const statusPlan: ClaimStatus[] = faker.helpers.shuffle(
      Array.from({ length: claimTarget }, (_, i) => {
        const r = i / claimTarget;
        if (r < 0.3) return "approved";
        if (r < 0.43) return "rejected";
        if (r < 0.58) return "under_review";
        if (r < 0.73) return "pending_approval";
        if (r < 0.83) return "info_requested";
        if (r < 0.93) return "draft";
        return "withdrawn";
      }),
    );

    for (const [i, target] of statusPlan.entries()) {
      const entry = products[i % products.length];
      const customer = customers[i % customers.length];
      const policy = policies.find((p) => String(p.customerId) === String(customer._id) && String(p.productId) === String(entry.product._id))!;
      // Open motor claims at Aarohan are recent thefts so the demo shows v2's parallel fraud check.
      const showcaseParallel = orgIndex === 0 && entry.type === "vehicle" && ["under_review", "pending_approval"].includes(target);
      const maxAgeDays = showcaseParallel ? 12 : 85;
      const submittedAt = target === "draft" ? null : new Date(now.getTime() - faker.number.int({ min: target === "approved" || target === "rejected" ? 5 : 0, max: maxAgeDays }) * DAY - faker.number.int({ min: 0, max: 20 }) * HOUR);
      const anchor = submittedAt ?? new Date(now.getTime() - faker.number.int({ min: 0, max: 6 }) * DAY);

      // Version pinning mirrors reality: claims filed before the v2 publish stay on v1.
      const pick = <T extends { publishedAt: Date }>(list: T[]) => [...list].reverse().find((v) => v.publishedAt <= anchor) ?? list[0];
      const formVersion = pick(entry.versions.forms);
      const workflowVersion = pick(entry.versions.workflows);
      const formSchema = formVersion.definition as FormSchema;

      let raw: Record<string, unknown>;
      if (entry.type === "vehicle") raw = vehicleData(anchor, formVersion.version as 1 | 2, showcaseParallel || (orgIndex === 0 && i % 9 === 0) ? { incidentType: "theft" } : undefined);
      else if (entry.type === "property") raw = propertyData(anchor, { tenantStructural: target === "rejected" && i % 4 === 0 });
      else if (entry.type === "travel") raw = travelData(anchor, { shortDelay: target === "rejected" && i % 3 === 0 ? true : undefined, reason: target === "rejected" && i % 3 === 0 ? "flight_delay" : undefined });
      else raw = healthData(anchor);

      const result = validateSubmission(formSchema, raw);
      if (!result.valid) throw new Error(`Seed data invalid for ${entry.product.code}: ${JSON.stringify(result.errors)}`);
      const amount = Math.min(result.claimAmount ?? 0, entry.product.coverageLimit);
      const maxPayable = Math.max(0, entry.product.coverageLimit - entry.product.deductible);

      const seq = (await Counter.findOneAndUpdate({ _id: `claim:${org._id}` }, { $inc: { seq: 1 } }, { upsert: true, new: true })).seq;
      const claimNumber = `CLM-${anchor.getFullYear()}-${String(seq).padStart(5, "0")}`;
      const context = { amount, insuranceType: entry.type as InsuranceType, productCode: entry.product.code, priority: "normal", data: result.data, flags: {} as Record<string, unknown> };
      const outcome = evaluateRules(engineRules, context);
      context.flags = outcome.flags;

      const claim = new Claim({
        organizationId: org._id,
        claimNumber,
        productId: entry.product._id,
        product: { name: entry.product.name, code: entry.product.code, type: entry.type },
        policyId: policy._id,
        policyNumber: policy.policyNumber,
        customerId: customer._id,
        customerName: customer.name,
        formId: entry.form._id,
        formVersionId: formVersion._id,
        formVersion: formVersion.version,
        data: result.data,
        title: `${entry.product.name} claim`,
        incidentDate: typeof result.data.incident_date === "string" ? new Date(result.data.incident_date) : null,
        amountRequested: amount,
        currency: "INR",
        status: "draft",
        requiredDocuments: [
          ...PRODUCT_DOCS[entry.type].map((d) => ({ key: d.key, label: d.label, source: "product", mandatory: true })),
          ...(target === "draft" ? [] : outcome.requestedDocuments.map((d) => ({ key: d.key, label: d.label, source: "rule", mandatory: true }))),
        ],
      });
      claim.set("createdAt", new Date(anchor.getTime() - 2 * HOUR));

      const docsToCreate: Array<{ key: string; label: string; status: "pending" | "verified" | "rejected"; by: Types.ObjectId; byName: string; at: Date }> = [];
      const audits: Array<Record<string, unknown>> = [
        { action: "claim.draft_created", summary: `Draft ${claimNumber} created on form v${formVersion.version}`, actorId: customer._id, actorName: customer.name, actorRole: "customer", createdAt: new Date(anchor.getTime() - 2 * HOUR) },
      ];

      if (target === "draft") {
        if (faker.datatype.boolean(0.5)) docsToCreate.push({ key: PRODUCT_DOCS[entry.type][0].key, label: PRODUCT_DOCS[entry.type][0].label, status: "pending", by: customer._id, byName: customer.name, at: anchor });
      } else {
        claim.submittedAt = submittedAt!;
        claim.workflowId = entry.workflow._id;
        claim.workflowVersionId = workflowVersion._id;
        claim.workflowVersion = workflowVersion.version;
        claim.maxPayable = maxPayable;
        claim.flags = outcome.flags;
        claim.priority = outcome.priority ?? "normal";
        claim.ruleResults = { matched: outcome.matched.map((m) => ({ name: m.name, reason: m.reason })), notes: outcome.notes } as typeof claim.ruleResults;
        audits.push({ action: "claim.submitted", summary: `Submitted for INR ${amount} (form v${formVersion.version}, workflow v${workflowVersion.version})`, actorId: customer._id, actorName: customer.name, actorRole: "customer", createdAt: submittedAt, changes: [{ field: "status", from: "draft", to: "submitted" }], meta: { rulesMatched: outcome.matched.map((m) => m.name) } });
        for (const d of [...PRODUCT_DOCS[entry.type], ...outcome.requestedDocuments]) {
          const settled = ["approved", "rejected", "withdrawn"].includes(target);
          const hold = target === "info_requested" && outcome.requestedDocuments.some((r) => r.key === d.key);
          if (hold) continue;
          docsToCreate.push({ key: d.key, label: d.label, status: settled ? "verified" : faker.helpers.arrayElement(["pending", "pending", "verified"]), by: customer._id, byName: customer.name, at: submittedAt! });
        }
        simulateWorkflow(claim, workflowVersion.definition as WorkflowDefinition, target, context, staffByRole, submittedAt!, now, maxPayable, audits);
      }

      await claim.save();
      totalClaims++;

      for (const d of docsToCreate) {
        const storedName = `${randomBytes(16).toString("hex")}.pdf`;
        const bytes = MINIMAL_PDF(`${claimNumber} ${d.label}`);
        fs.writeFileSync(path.join(uploadDir, storedName), bytes);
        const reviewer = staffByRole("claims_officer")[0];
        await ClaimDocument.create({
          organizationId: org._id,
          claimId: claim._id,
          uploadedBy: d.by,
          uploadedByName: d.byName,
          docType: d.key,
          originalName: `${d.key}.pdf`,
          storedName,
          mimeType: "application/pdf",
          size: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
          status: d.status,
          verifiedBy: d.status === "pending" ? null : reviewer._id,
          verifiedByName: d.status === "pending" ? null : reviewer.name,
          verifiedAt: d.status === "pending" ? null : new Date(d.at.getTime() + 6 * HOUR),
          comments: d.status === "verified" && faker.datatype.boolean(0.3) ? [{ userId: reviewer._id, name: reviewer.name, role: "claims_officer", text: "Matches policy records", at: new Date(d.at.getTime() + 6 * HOUR) }] : [],
        });
      }

      await AuditLog.insertMany(audits.map((a) => ({ organizationId: org._id, entityType: "claim", entityId: claim._id, claimId: claim._id, ...a })));

      // Notifications for work currently waiting on staff, and decisions for customers
      if (claim.currentStage && ["under_review", "pending_approval"].includes(claim.status)) {
        const assignees = staffByRole(claim.currentStage.assigneeRole as StaffRole);
        await Notification.insertMany(assignees.map((u) => ({ organizationId: org._id, userId: u._id, type: "claim_assigned", title: `Claim ${claimNumber} needs ${claim.currentStage!.type === "review" ? "review" : "approval"}`, message: `${customer.name} • ${entry.product.name} — stage "${claim.currentStage!.name}"`, claimId: claim._id, createdAt: claim.currentStage!.enteredAt })));
      }
      if (["approved", "rejected", "info_requested"].includes(claim.status)) {
        await Notification.create({ organizationId: org._id, userId: customer._id, type: claim.status === "info_requested" ? "info_requested" : `claim_${claim.status}`, title: `Claim ${claimNumber} ${claim.status === "info_requested" ? "needs more information" : claim.status}`, message: claim.status === "info_requested" ? claim.infoRequest?.message ?? "" : claim.decisionReason, claimId: claim._id, readAt: faker.datatype.boolean(0.5) ? now : null });
      }
    }
    log(`  ✓ ${org.name}: ${users.length} users, ${products.length} products, ${rules.length} rules, ${policies.length} policies, ${claimTarget} claims`);
  }

  log(`Seeded 3 organizations, ${userCount} users, ${ORGS.reduce((s, o) => s + o.products.length, 0)} products, ${formCount} forms, ${workflowCount} workflows, ${totalClaims} claims.`);
}

/**
 * Walks a claim through its pinned workflow using the REAL routing engine, stopping at a point
 * that matches the target status. Keeps seeded history/stages consistent with live behaviour.
 */
function simulateWorkflow(
  claim: InstanceType<typeof Claim>,
  definition: WorkflowDefinition,
  target: ClaimStatus,
  context: Parameters<typeof resolveNextStage>[2],
  staffByRole: (role: StaffRole) => Staff[],
  submittedAt: Date,
  now: Date,
  maxPayable: number,
  audits: Array<Record<string, unknown>>,
) {
  let cursor = new Date(submittedAt.getTime() + faker.number.int({ min: 1, max: 4 }) * HOUR);
  let index = -1;
  const route: number[] = [];
  // Precompute the route so we can decide where an open claim currently sits.
  for (let r = resolveNextStage(definition, -1, context); r.kind === "stage"; r = resolveNextStage(definition, r.index, context)) route.push(r.index);
  const first = resolveNextStage(definition, -1, context);
  const isOpen = ["under_review", "pending_approval", "info_requested"].includes(target);
  // Prefer parking open claims on a parallel-approval stage when their route has one (demo visibility).
  const parallelStage = route.find((i) => definition.stages[i].requiredApprovals > 1);
  const stopAt = !isOpen ? -1 : parallelStage !== undefined && target !== "info_requested" && faker.datatype.boolean(0.8) ? parallelStage : route[faker.number.int({ min: 0, max: Math.max(0, route.length - 1) })];

  const close = (status: "approved" | "rejected" | "withdrawn", reason: string, at: Date) => {
    claim.status = status;
    claim.decisionReason = reason;
    claim.decidedAt = at;
    claim.processingHours = Math.round(((at.getTime() - submittedAt.getTime()) / HOUR) * 10) / 10;
    claim.currentStage = null;
  };

  if (first.kind === "auto_rejected") {
    claim.stageHistory.push({ index: first.index, key: first.stage.key, name: first.stage.name, enteredAt: cursor, exitedAt: cursor, outcome: "auto_rejected", actorName: "System", comment: first.reason });
    close("rejected", first.reason, cursor);
    audits.push({ action: "claim.rejected", summary: `Claim rejected: ${first.reason}`, actorName: "System", actorRole: "system", createdAt: cursor });
    return;
  }

  if (target === "withdrawn") {
    const s = definition.stages[0];
    claim.stageHistory.push({ index: 0, key: s.key, name: s.name, enteredAt: cursor, exitedAt: new Date(cursor.getTime() + 5 * HOUR), outcome: "skipped", actorName: claim.customerName, comment: "Withdrawn by customer" });
    close("withdrawn", "Customer settled the matter privately", new Date(cursor.getTime() + 5 * HOUR));
    audits.push({ action: "claim.withdrawn", summary: "Claim withdrawn by customer", actorName: claim.customerName, actorRole: "customer", createdAt: claim.decidedAt });
    return;
  }

  const rejectAt = target === "rejected" ? route[faker.number.int({ min: 0, max: route.length - 1 })] : -1;

  let r: StageResolution = first;
  for (; r.kind === "stage"; r = resolveNextStage(definition, index, context)) {
    for (let skipped = index + 1; skipped < r.index; skipped++) {
      const s = definition.stages[skipped];
      claim.stageHistory.push({ index: skipped, key: s.key, name: s.name, enteredAt: cursor, exitedAt: cursor, outcome: "skipped", actorName: "System", comment: "Entry condition not met" });
    }
    index = r.index;
    const stage = r.stage;
    const assignees = staffByRole(stage.assigneeRole);
    const enteredAt = cursor;
    audits.push({ action: "workflow.stage_entered", summary: `Moved to stage "${stage.name}" (${stage.assigneeRole})`, actorName: "System", actorRole: "system", createdAt: enteredAt });

    if (index === stopAt) {
      // Open claim: sits in this stage. Spread due dates: some overdue, some due soon, most fine.
      const ageHours = faker.helpers.weightedArrayElement([
        { weight: 3, value: faker.number.int({ min: 1, max: Math.max(2, stage.slaHours - 30) }) },
        { weight: 2, value: faker.number.int({ min: Math.max(1, stage.slaHours - 20), max: stage.slaHours - 1 }) },
        { weight: 2, value: stage.slaHours + faker.number.int({ min: 2, max: 72 }) },
      ]);
      const stageEntered = new Date(Math.max(enteredAt.getTime(), now.getTime() - ageHours * HOUR));
      const partial = stage.requiredApprovals > 1 && faker.datatype.boolean(0.7) ? [{ userId: assignees[0]._id, name: assignees[0].name, comment: "Looks consistent", at: new Date(stageEntered.getTime() + HOUR) }] : [];
      claim.currentStage = { index, key: stage.key, name: stage.name, type: stage.type, assigneeRole: stage.assigneeRole, requiredApprovals: stage.requiredApprovals, approvals: partial, enteredAt: stageEntered, dueAt: new Date(stageEntered.getTime() + stage.slaHours * HOUR), escalated: false, escalatedAt: null } as unknown as typeof claim.currentStage;
      claim.status = stage.type === "review" ? "under_review" : "pending_approval";
      if (target === "info_requested" && stage.allowRequestInfo) {
        const officer = assignees[0];
        const missingRuleDocs = claim.requiredDocuments.filter((d) => d.source === "rule").map((d) => d.key);
        claim.status = "info_requested";
        claim.infoRequest = {
          message: missingRuleDocs.length ? `Please upload: ${missingRuleDocs.join(", ").replace(/_/g, " ")}` : faker.helpers.arrayElement(["Please share clearer photos of the damage.", "The invoice total does not match the claimed amount — please upload the final invoice.", "Please confirm the incident location with a map pin or address proof."]),
          documents: missingRuleDocs,
          requestedBy: officer._id,
          requestedByName: officer.name,
          requestedAt: new Date(stageEntered.getTime() + 2 * HOUR),
          respondedAt: null,
        } as unknown as typeof claim.infoRequest;
        claim.stageHistory.push({ index, key: stage.key, name: stage.name, enteredAt: stageEntered, exitedAt: new Date(stageEntered.getTime() + 2 * HOUR), outcome: "info_requested", actorId: officer._id, actorName: officer.name, comment: claim.infoRequest!.message! });
        audits.push({ action: "claim.info_requested", summary: `Additional information requested at "${stage.name}"`, actorId: officer._id, actorName: officer.name, actorRole: stage.assigneeRole, createdAt: new Date(stageEntered.getTime() + 2 * HOUR) });
      }
      return;
    }

    const spent = faker.number.int({ min: 2, max: Math.round(stage.slaHours * 1.3) });
    cursor = new Date(enteredAt.getTime() + spent * HOUR);
    const actor = faker.helpers.arrayElement(assignees);

    if (index === rejectAt) {
      const reason = faker.helpers.arrayElement(["Damage inconsistent with the reported incident", "Policy exclusion applies (wear and tear)", "Documents could not be verified", "Pre-existing condition not disclosed", "Loss not covered under the selected plan"]);
      claim.stageHistory.push({ index, key: stage.key, name: stage.name, enteredAt, exitedAt: cursor, outcome: "rejected", actorId: actor._id, actorName: actor.name, comment: reason });
      close("rejected", reason, cursor);
      audits.push({ action: "claim.rejected", summary: `Claim rejected: ${reason}`, actorId: actor._id, actorName: actor.name, actorRole: stage.assigneeRole, createdAt: cursor });
      return;
    }

    const approvers = assignees.slice(0, stage.requiredApprovals);
    const outcomeLabel = stage.type === "review" ? "forwarded" : "approved";
    for (const a of approvers) audits.push({ action: `workflow.${outcomeLabel}`, summary: `${stage.name}: ${outcomeLabel} by ${a.name}`, actorId: a._id, actorName: a.name, actorRole: stage.assigneeRole, createdAt: cursor });
    claim.stageHistory.push({ index, key: stage.key, name: stage.name, enteredAt, exitedAt: cursor, outcome: outcomeLabel, actorId: actor._id, actorName: approvers[approvers.length - 1].name, comment: faker.helpers.arrayElement(["Verified against policy", "All documents in order", "Estimate within market rates", ""]) });
  }

  if (r.kind === "auto_rejected") {
    claim.stageHistory.push({ index: r.index, key: r.stage.key, name: r.stage.name, enteredAt: cursor, exitedAt: cursor, outcome: "auto_rejected", actorName: "System", comment: r.reason });
    close("rejected", r.reason, cursor);
    audits.push({ action: "claim.rejected", summary: `Claim rejected: ${r.reason}`, actorName: "System", actorRole: "system", createdAt: cursor });
    return;
  }

  // Workflow completed → approved (rejections returned above)
  const approved = Math.min(maxPayable, Math.round((claim.amountRequested * faker.number.float({ min: 0.75, max: 1 })) / 100) * 100);
  claim.amountApproved = approved;
  close("approved", "All workflow stages approved", cursor);
  audits.push({ action: "claim.approved", summary: `Claim approved for INR ${approved}`, actorName: "System", actorRole: "system", createdAt: cursor });
}
