import bcrypt from "bcryptjs";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { Product } from "../server/models/product.model";
import { User } from "../server/models/user.model";
import { app, auth, createTenant, login, PASSWORD, submitClaim, testForm } from "./helpers/fixtures";

describe("organization isolation", () => {
  it("never returns another organization's claim (404, not 403)", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");
    const claimId = await submitClaim(a);

    for (const token of [b.tokens.admin, b.tokens.officer, b.tokens.reviewer, b.tokens.customer]) {
      const res = await request(app).get(`/api/claims/${claimId}`).set(auth(token));
      expect(res.status).toBe(404);
    }
    const timeline = await request(app).get(`/api/claims/${claimId}/timeline`).set(auth(b.tokens.admin));
    expect(timeline.status).toBe(404);
  });

  it("lists only the caller's organization data", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");
    await submitClaim(a);
    await submitClaim(a);
    await submitClaim(b);

    const listB = await request(app).get("/api/claims").set(auth(b.tokens.officer));
    expect(listB.status).toBe(200);
    expect(listB.body.pagination.total).toBe(1);
    expect(listB.body.data.every((c: { organizationId: string }) => c.organizationId === b.orgId)).toBe(true);

    const products = await request(app).get("/api/products").set(auth(b.tokens.admin));
    expect(products.body.data.map((p: { _id: string }) => p._id)).toEqual([b.productId]);

    const users = await request(app).get("/api/users").set(auth(b.tokens.admin));
    expect(users.body.data.every((u: { organizationId: { _id: string } }) => u.organizationId._id === b.orgId)).toBe(true);
  });

  it("blocks cross-tenant writes and ignores organizationId sent in the body", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");

    const patch = await request(app).patch(`/api/products/${a.productId}`).set(auth(b.tokens.admin)).send({ coverageLimit: 1 });
    expect(patch.status).toBe(404);
    expect((await Product.findById(a.productId))!.coverageLimit).toBe(500000);

    const publish = await request(app).post(`/api/forms/${a.formId}/publish`).set(auth(b.tokens.admin)).send({});
    expect(publish.status).toBe(404);

    // A product linking another tenant's form is refused
    const linked = await request(app).post("/api/products").set(auth(b.tokens.admin)).send({ name: "Sneaky", code: "SNEAK", type: "vehicle", coverageLimit: 1000, formId: a.formId });
    expect(linked.status).toBe(404);

    // organizationId in the body is stripped by validation; the record lands in the caller's org
    const created = await request(app).post("/api/products").set(auth(b.tokens.admin)).send({ name: "Mine", code: "MINE", type: "travel", coverageLimit: 1000, organizationId: a.orgId });
    expect(created.status).toBe(201);
    expect(created.body.data.organizationId).toBe(b.orgId);
  });

  it("customers only see their own claims inside their organization", async () => {
    const a = await createTenant("alpha");
    const claimId = await submitClaim(a);
    const other = await request(app).get(`/api/claims/${claimId}`).set(auth(a.tokens.customer2));
    expect(other.status).toBe(404);
    const list = await request(app).get("/api/claims").set(auth(a.tokens.customer2));
    expect(list.body.pagination.total).toBe(0);
  });

  it("dashboards are scoped to the caller's organization", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");
    await submitClaim(a);
    const dash = await request(app).get("/api/dashboard").set(auth(b.tokens.admin));
    expect(dash.status).toBe(200);
    expect(dash.body.data.totals.total).toBe(0);
  });
});

describe("role permissions", () => {
  it("requires authentication", async () => {
    expect((await request(app).get("/api/claims")).status).toBe(401);
    expect((await request(app).get("/api/claims").set(auth("not-a-token"))).status).toBe(401);
  });

  it("enforces the permission matrix at the API level", async () => {
    const t = await createTenant("alpha");
    const draft = { name: "New form", draftSchema: testForm() };

    expect((await request(app).post("/api/forms").set(auth(t.tokens.customer)).send(draft)).status).toBe(403);
    expect((await request(app).post("/api/forms").set(auth(t.tokens.officer)).send(draft)).status).toBe(403);
    expect((await request(app).post("/api/forms").set(auth(t.tokens.admin)).send(draft)).status).toBe(201);

    expect((await request(app).post(`/api/workflows/${t.workflowId}/publish`).set(auth(t.tokens.reviewer)).send({})).status).toBe(403);
    expect((await request(app).post("/api/users").set(auth(t.tokens.officer)).send({ name: "X Y", email: "x@y.test", password: "Password@123", role: "customer" })).status).toBe(403);
    expect((await request(app).get("/api/reports").set(auth(t.tokens.reviewer))).status).toBe(403);
    expect((await request(app).get("/api/audit-logs").set(auth(t.tokens.customer))).status).toBe(403);
    expect((await request(app).get("/api/dashboard").set(auth(t.tokens.customer))).status).toBe(403);
    // Staff cannot file claims on behalf of customers
    expect((await request(app).post("/api/claims").set(auth(t.tokens.officer)).send({ policyId: t.policyId })).status).toBe(403);
    // Only super admins manage organizations
    expect((await request(app).get("/api/organizations").set(auth(t.tokens.admin))).status).toBe(403);
  });

  it("super admin manages organizations but cannot reach tenant claim data", async () => {
    const t = await createTenant("alpha");
    await User.create({ organizationId: null, name: "Root", email: "root@platform.test", passwordHash: await bcrypt.hash(PASSWORD, 4), role: "super_admin" });
    const token = await login("root@platform.test");
    expect((await request(app).get("/api/organizations").set(auth(token))).status).toBe(200);
    expect((await request(app).get("/api/claims").set(auth(token))).status).toBe(403);
    expect((await request(app).get(`/api/products/${t.productId}`).set(auth(token))).status).toBe(403);
  });

  it("deactivated users are locked out immediately, even with a valid token", async () => {
    const t = await createTenant("alpha");
    await User.updateOne({ _id: t.userIds.officer }, { isActive: false });
    expect((await request(app).get("/api/claims").set(auth(t.tokens.officer))).status).toBe(401);
  });
});
