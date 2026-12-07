import bcrypt from "bcryptjs";
import request from "supertest";
import type { Express } from "express";
import { createApiApp } from "../../server/app";
import { Form, FormVersion } from "../../server/models/form.model";
import { Organization } from "../../server/models/organization.model";
import { Policy } from "../../server/models/policy.model";
import { Product } from "../../server/models/product.model";
import { User } from "../../server/models/user.model";
import { Workflow, WorkflowVersion } from "../../server/models/workflow.model";
import type { FormSchema, Role, WorkflowDefinition } from "../../shared/types";

export const app: Express = createApiApp();
export const PASSWORD = "Password@123";

/** A compact claim form exercising conditional visibility, conditional required and a calculated amount. */
export function testForm(): FormSchema {
  return {
    sections: [
      {
        id: "s1",
        title: "Incident",
        fields: [
          { id: "1", key: "incident_date", label: "Incident date", type: "date", required: true, validation: { maxDate: "today" } },
          { id: "2", key: "cause", label: "Cause", type: "select", required: true, options: [{ label: "Accident", value: "accident" }, { label: "Theft", value: "theft" }] },
          {
            id: "3",
            key: "police_report",
            label: "Police report number",
            type: "text",
            visibleWhen: { combinator: "and", conditions: [{ field: "cause", operator: "eq", value: "theft" }] },
            requiredWhen: { combinator: "and", conditions: [{ field: "cause", operator: "eq", value: "theft" }] },
          },
          { id: "4", key: "repair_cost", label: "Repair cost", type: "number", required: true, validation: { min: 0 } },
          { id: "5", key: "extra_cost", label: "Extra cost", type: "number", validation: { min: 0 } },
          { id: "6", key: "total", label: "Total", type: "calculated", formula: "{repair_cost} + {extra_cost}", isClaimAmount: true, validation: { min: 1 } },
          { id: "7", key: "declaration", label: "Declaration", type: "checkbox", required: true },
        ],
      },
    ],
  };
}

export function testWorkflow(): WorkflowDefinition {
  return {
    stages: [
      { key: "review", name: "Review", type: "review", assigneeRole: "claims_officer", requiredApprovals: 1, slaHours: 24, allowRequestInfo: true, escalateToRole: "org_admin" },
      { key: "approval", name: "Approval", type: "approval", assigneeRole: "reviewer", requiredApprovals: 1, slaHours: 48, allowRequestInfo: true },
      {
        key: "senior",
        name: "Senior approval",
        type: "approval",
        assigneeRole: "org_admin",
        requiredApprovals: 1,
        slaHours: 48,
        allowRequestInfo: false,
        entryCondition: { combinator: "or", conditions: [{ field: "amount", operator: "gt", value: 100000 }, { field: "flags.requiresSeniorApproval", operator: "is_true" }] },
      },
    ],
  };
}

export function validClaimData(overrides: Record<string, unknown> = {}) {
  return { incident_date: new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10), cause: "accident", repair_cost: 20000, extra_cost: 1000, declaration: true, ...overrides };
}

export interface TenantFixture {
  orgId: string;
  productId: string;
  formId: string;
  workflowId: string;
  policyId: string;
  tokens: Record<"admin" | "officer" | "reviewer" | "reviewer2" | "customer" | "customer2", string>;
  userIds: Record<"admin" | "officer" | "reviewer" | "reviewer2" | "customer" | "customer2", string>;
}

export async function login(email: string): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.token as string;
}

/** Creates a complete tenant: org, staff + customers, published form & workflow, product and a policy. */
export async function createTenant(slug: string, opts: { form?: FormSchema; workflow?: WorkflowDefinition; requiredDocuments?: Array<{ key: string; label: string }> } = {}): Promise<TenantFixture> {
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  const org = await Organization.create({ name: `Org ${slug}`, slug });
  const make = (key: string, role: Role) => ({ organizationId: org._id, name: `${key} ${slug}`, email: `${key}@${slug}.test`, passwordHash, role });
  const users = await User.insertMany([
    make("admin", "org_admin"),
    make("officer", "claims_officer"),
    make("reviewer", "reviewer"),
    make("reviewer2", "reviewer"),
    make("customer", "customer"),
    make("customer2", "customer"),
  ]);

  const formSchema = opts.form ?? testForm();
  const form = await Form.create({ organizationId: org._id, name: "Test form", draftSchema: formSchema, hasUnpublishedChanges: false, latestVersion: 1 });
  const fv = await FormVersion.create({ organizationId: org._id, formId: form._id, version: 1, definition: formSchema });
  form.latestVersionId = fv._id;
  await form.save();

  const wfDef = opts.workflow ?? testWorkflow();
  const workflow = await Workflow.create({ organizationId: org._id, name: "Test workflow", draftDefinition: wfDef, hasUnpublishedChanges: false, latestVersion: 1 });
  const wv = await WorkflowVersion.create({ organizationId: org._id, workflowId: workflow._id, version: 1, definition: wfDef });
  workflow.latestVersionId = wv._id;
  await workflow.save();

  const product = await Product.create({
    organizationId: org._id,
    name: "Test Motor",
    code: "TMOTOR",
    type: "vehicle",
    coverageLimit: 500000,
    deductible: 0,
    formId: form._id,
    workflowId: workflow._id,
    requiredDocuments: (opts.requiredDocuments ?? []).map((d) => ({ ...d, mandatory: true })),
  });
  const policy = await Policy.create({
    organizationId: org._id,
    customerId: users[4]._id,
    productId: product._id,
    policyNumber: `POL-${slug}`,
    sumInsured: 500000,
    startDate: new Date(Date.now() - 365 * 86400000),
    endDate: new Date(Date.now() + 365 * 86400000),
  });

  const keys = ["admin", "officer", "reviewer", "reviewer2", "customer", "customer2"] as const;
  const tokens = {} as TenantFixture["tokens"];
  const userIds = {} as TenantFixture["userIds"];
  for (const [i, key] of keys.entries()) {
    tokens[key] = await login(`${key}@${slug}.test`);
    userIds[key] = String(users[i]._id);
  }
  return { orgId: String(org._id), productId: String(product._id), formId: String(form._id), workflowId: String(workflow._id), policyId: String(policy._id), tokens, userIds };
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Customer creates + submits a claim; returns the claim id. */
export async function submitClaim(t: TenantFixture, data: Record<string, unknown> = validClaimData()): Promise<string> {
  const draft = await request(app).post("/api/claims").set(auth(t.tokens.customer)).send({ policyId: t.policyId });
  if (draft.status !== 201) throw new Error(`draft failed: ${JSON.stringify(draft.body)}`);
  const id = draft.body.data._id as string;
  const res = await request(app).post(`/api/claims/${id}/submit`).set(auth(t.tokens.customer)).send({ data });
  if (res.status !== 200) throw new Error(`submit failed: ${JSON.stringify(res.body)}`);
  return id;
}

export async function act(token: string, claimId: string, body: Record<string, unknown>) {
  return request(app).post(`/api/claims/${claimId}/actions`).set(auth(token)).send(body);
}

export async function getClaim(token: string, claimId: string) {
  return request(app).get(`/api/claims/${claimId}`).set(auth(token));
}
