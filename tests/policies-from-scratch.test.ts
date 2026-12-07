import bcrypt from "bcryptjs";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { User } from "../server/models/user.model";
import { act, app, auth, createTenant, login, PASSWORD, testForm, testWorkflow, validClaimData } from "./helpers/fixtures";

const today = () => new Date().toISOString().slice(0, 10);
const nextYear = () => new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
const monthAgo = () => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

describe("policy issuing", () => {
  it("only an org admin can issue, and only to customers and products of their own organization", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");
    const body = { customerId: a.userIds.customer2, productId: a.productId, sumInsured: 200000, startDate: today(), endDate: nextYear() };

    expect((await request(app).post("/api/policies").set(auth(a.tokens.customer)).send(body)).status).toBe(403);
    expect((await request(app).post("/api/policies").set(auth(a.tokens.officer)).send(body)).status).toBe(403);
    expect((await request(app).post("/api/policies").set(auth(b.tokens.admin)).send(body)).status).toBe(404);
    expect((await request(app).post("/api/policies").set(auth(a.tokens.admin)).send({ ...body, customerId: a.userIds.officer })).status).toBe(404);
    expect((await request(app).post("/api/policies").set(auth(a.tokens.admin)).send({ ...body, sumInsured: 9_000_000 })).status).toBe(400);
    expect((await request(app).post("/api/policies").set(auth(a.tokens.admin)).send({ ...body, endDate: body.startDate })).status).toBe(400);

    const ok = await request(app).post("/api/policies").set(auth(a.tokens.admin)).send(body);
    expect(ok.status).toBe(201);
    expect(ok.body.data.policyNumber).toMatch(/^POL-TMOTOR-\d{4}-00001$/);
    expect(ok.body.data.customerId.email).toBe("customer2@alpha.test");

    // The customer sees it and is notified
    const mine = await request(app).get("/api/policies").set(auth(a.tokens.customer2));
    expect(mine.body.data.map((p: { policyNumber: string }) => p.policyNumber)).toEqual([ok.body.data.policyNumber]);
    const notes = await request(app).get("/api/notifications").set(auth(a.tokens.customer2));
    expect(notes.body.data[0].title).toBe("New policy issued");
  });
});

describe("starting from an empty database", () => {
  it("super admin → organization → configuration → sign-up → policy → claim → decision", async () => {
    await User.create({ organizationId: null, name: "Platform Admin", email: "root@platform.test", passwordHash: await bcrypt.hash(PASSWORD, 4), role: "super_admin" });
    const root = await login("root@platform.test");

    // 1. Super admin creates the insurer together with its first admin
    const org = await request(app)
      .post("/api/organizations")
      .set(auth(root))
      .send({ name: "Fresh Insurance", slug: "fresh", admin: { name: "Fresh Admin", email: "admin@fresh.test", password: PASSWORD } });
    expect(org.status).toBe(201);
    const admin = await login("admin@fresh.test");

    // 2. Org admin builds and publishes a form and a workflow, then a product that uses them
    const form = await request(app).post("/api/forms").set(auth(admin)).send({ name: "Motor claim", insuranceType: "vehicle", draftSchema: testForm() });
    expect(form.status).toBe(201);
    expect((await request(app).post(`/api/forms/${form.body.data._id}/publish`).set(auth(admin)).send({})).status).toBe(201);
    const wf = await request(app).post("/api/workflows").set(auth(admin)).send({ name: "Motor approval", draftDefinition: testWorkflow() });
    expect(wf.status).toBe(201);
    expect((await request(app).post(`/api/workflows/${wf.body.data._id}/publish`).set(auth(admin)).send({})).status).toBe(201);
    const product = await request(app)
      .post("/api/products")
      .set(auth(admin))
      .send({ name: "Motor Basic", code: "MOTOR", type: "vehicle", coverageLimit: 300000, formId: form.body.data._id, workflowId: wf.body.data._id });
    expect(product.status).toBe(201);

    // 3. Staff accounts
    for (const [email, role] of [["officer@fresh.test", "claims_officer"], ["reviewer@fresh.test", "reviewer"]]) {
      expect((await request(app).post("/api/users").set(auth(admin)).send({ name: role, email, password: PASSWORD, role })).status).toBe(201);
    }

    // 4. A customer signs up; without a policy they cannot start a claim yet
    const signup = await request(app).post("/api/auth/register").send({ organizationId: org.body.data._id, name: "Riya Shah", email: "riya@example.com", password: PASSWORD });
    expect(signup.status).toBe(201);
    const customer = signup.body.data.token;
    expect((await request(app).get("/api/policies").set(auth(customer))).body.data).toHaveLength(0);

    // 5. Org admin issues a policy, the customer files a claim
    const policy = await request(app)
      .post("/api/policies")
      .set(auth(admin))
      .send({ customerId: signup.body.data.user.id, productId: product.body.data._id, sumInsured: 250000, startDate: monthAgo(), endDate: nextYear() });
    expect(policy.status).toBe(201);
    const draft = await request(app).post("/api/claims").set(auth(customer)).send({ policyId: policy.body.data._id });
    expect(draft.status).toBe(201);
    expect((await request(app).post(`/api/claims/${draft.body.data._id}/submit`).set(auth(customer)).send({ data: validClaimData() })).status).toBe(200);

    // 6. Officer forwards, reviewer approves
    expect((await act(await login("officer@fresh.test"), draft.body.data._id, { action: "approve" })).status).toBe(200);
    const decision = await act(await login("reviewer@fresh.test"), draft.body.data._id, { action: "approve", approvedAmount: 40000 });
    expect(decision.status).toBe(200);
    const claim = (await request(app).get(`/api/claims/${draft.body.data._id}`).set(auth(customer))).body.data.claim;
    expect(claim.status).toBe("approved");
  });
});
