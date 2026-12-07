import request from "supertest";
import { describe, expect, it } from "vitest";
import { Organization } from "../server/models/organization.model";
import { User } from "../server/models/user.model";
import { app, auth, createTenant, submitClaim } from "./helpers/fixtures";

const signup = (body: Record<string, unknown>) => request(app).post("/api/auth/register").send(body);

describe("customer sign-up", () => {
  it("lists only active organizations, with id and name only", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");
    await Organization.updateOne({ _id: b.orgId }, { isActive: false });

    const res = await request(app).get("/api/auth/organizations");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([{ id: a.orgId, name: "Org alpha" }]);
  });

  it("creates a signed-in customer and ignores any role in the request", async () => {
    const t = await createTenant("alpha");
    const res = await signup({ organizationId: t.orgId, name: "Asha Rao", email: "Asha@Example.com", password: "Secret@123", role: "org_admin" });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe("customer");
    expect(res.body.data.user.organization.id).toBe(t.orgId);
    expect(res.headers["set-cookie"]?.[0]).toMatch(/cf_token=/);

    const saved = await User.findOne({ email: "asha@example.com" }).lean();
    expect(saved?.role).toBe("customer");

    // The new account can sign in, and cannot reach staff-only APIs
    const login = await request(app).post("/api/auth/login").send({ email: "asha@example.com", password: "Secret@123" });
    expect(login.status).toBe(200);
    expect((await request(app).get("/api/users").set(auth(login.body.data.token))).status).toBe(403);
  });

  it("a new customer sees none of the other customers' claims", async () => {
    const t = await createTenant("alpha");
    await submitClaim(t);
    const res = await signup({ organizationId: t.orgId, name: "New Customer", email: "new@alpha.test", password: "Secret@123" });
    const list = await request(app).get("/api/claims").set(auth(res.body.data.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(0);
  });

  it("rejects duplicate emails, weak passwords and inactive organizations", async () => {
    const t = await createTenant("alpha");
    const dup = await signup({ organizationId: t.orgId, name: "Copy", email: "customer@alpha.test", password: "Secret@123" });
    expect(dup.status).toBe(409);

    const weak = await signup({ organizationId: t.orgId, name: "Weak", email: "weak@alpha.test", password: "short" });
    expect(weak.status).toBe(400);
    expect(weak.body.errors["body.password"]).toMatch(/at least 8/);

    await Organization.updateOne({ _id: t.orgId }, { isActive: false });
    const inactive = await signup({ organizationId: t.orgId, name: "Late", email: "late@alpha.test", password: "Secret@123" });
    expect(inactive.status).toBe(404);
  });
});
