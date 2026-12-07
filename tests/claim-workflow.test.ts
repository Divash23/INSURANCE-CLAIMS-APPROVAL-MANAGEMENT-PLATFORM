import request from "supertest";
import { describe, expect, it } from "vitest";
import { AuditLog } from "../server/models/audit-log.model";
import { Notification } from "../server/models/notification.model";
import { Rule } from "../server/models/rule.model";
import { runSlaEscalation } from "../server/services/sla.service";
import type { WorkflowDefinition } from "../shared/types";
import { act, app, auth, createTenant, getClaim, submitClaim, testWorkflow, validClaimData } from "./helpers/fixtures";

describe("backend validation of submissions", () => {
  it("rejects an invalid submission with field-level errors, even if the browser was bypassed", async () => {
    const t = await createTenant("alpha");
    const draft = await request(app).post("/api/claims").set(auth(t.tokens.customer)).send({ policyId: t.policyId });
    const res = await request(app)
      .post(`/api/claims/${draft.body.data._id}/submit`)
      .set(auth(t.tokens.customer))
      .send({ data: { cause: "theft", repair_cost: -5, declaration: false } });
    expect(res.status).toBe(422);
    expect(res.body.errors).toMatchObject({ incident_date: expect.any(String), police_report: expect.any(String), repair_cost: expect.any(String), declaration: expect.any(String) });
  });

  it("stores server-computed totals and strips hidden answers", async () => {
    const t = await createTenant("alpha");
    const id = await submitClaim(t, validClaimData({ total: 1, police_report: "IGNORED" }));
    const { body } = await getClaim(t.tokens.officer, id);
    expect(body.data.claim.amountRequested).toBe(21000);
    expect(body.data.claim.data.total).toBe(21000);
    expect(body.data.claim.data.police_report).toBeUndefined();
  });

  it("enforces coverage limits and mandatory documents", async () => {
    const t = await createTenant("alpha", { requiredDocuments: [{ key: "licence", label: "Driving licence" }] });
    const draft = await request(app).post("/api/claims").set(auth(t.tokens.customer)).send({ policyId: t.policyId });
    const id = draft.body.data._id;
    const tooBig = await request(app).post(`/api/claims/${id}/submit`).set(auth(t.tokens.customer)).send({ data: validClaimData({ repair_cost: 900000 }) });
    expect(tooBig.status).toBe(422);
    expect(JSON.stringify(tooBig.body.errors)).toMatch(/coverage limit/);
    const noDocs = await request(app).post(`/api/claims/${id}/submit`).set(auth(t.tokens.customer)).send({ data: validClaimData() });
    expect(noDocs.status).toBe(422);
    expect(noDocs.body.message).toMatch(/licence/);
  });
});

describe("workflow transitions", () => {
  it("review → approval → approved for a small claim (senior stage skipped)", async () => {
    const t = await createTenant("alpha");
    const id = await submitClaim(t);
    let claim = (await getClaim(t.tokens.officer, id)).body.data.claim;
    expect(claim.status).toBe("under_review");
    expect(claim.currentStage.key).toBe("review");

    expect((await act(t.tokens.officer, id, { action: "approve", comment: "Docs fine" })).status).toBe(200);
    claim = (await getClaim(t.tokens.reviewer, id)).body.data.claim;
    expect(claim.status).toBe("pending_approval");
    expect(claim.currentStage.key).toBe("approval");

    expect((await act(t.tokens.reviewer, id, { action: "approve", approvedAmount: 20000 })).status).toBe(200);
    claim = (await getClaim(t.tokens.customer, id)).body.data.claim;
    expect(claim.status).toBe("approved");
    expect(claim.amountApproved).toBe(20000);
    expect(claim.stageHistory.map((h: { key: string; outcome: string }) => `${h.key}:${h.outcome}`)).toEqual(["review:forwarded", "approval:approved", "senior:skipped"]);

    const customerNote = await Notification.findOne({ userId: t.userIds.customer, type: "claim_approved" });
    expect(customerNote).not.toBeNull();
    expect(await AuditLog.countDocuments({ claimId: id, action: "claim.approved" })).toBe(1);
  });

  it("routes large claims to senior approval (conditional routing on amount)", async () => {
    const t = await createTenant("alpha");
    const id = await submitClaim(t, validClaimData({ repair_cost: 150000 }));
    await act(t.tokens.officer, id, { action: "approve" });
    await act(t.tokens.reviewer, id, { action: "approve" });
    const claim = (await getClaim(t.tokens.admin, id)).body.data.claim;
    expect(claim.status).toBe("pending_approval");
    expect(claim.currentStage.key).toBe("senior");
    expect(claim.currentStage.assigneeRole).toBe("org_admin");
  });

  it("business rule: senior approval when amount exceeds a configured threshold, even below the workflow threshold", async () => {
    const t = await createTenant("alpha");
    await Rule.create({ organizationId: t.orgId, name: "Over 50k", condition: { combinator: "and", conditions: [{ field: "amount", operator: "gt", value: 50000 }] }, actions: [{ type: "require_senior_approval" }], order: 1 });
    const id = await submitClaim(t, validClaimData({ repair_cost: 60000 }));
    await act(t.tokens.officer, id, { action: "approve" });
    await act(t.tokens.reviewer, id, { action: "approve" });
    const claim = (await getClaim(t.tokens.admin, id)).body.data.claim;
    expect(claim.flags.requiresSeniorApproval).toBe(true);
    expect(claim.currentStage.key).toBe("senior");
  });

  it("business rule: requests additional documents and parks the claim in info_requested", async () => {
    const t = await createTenant("alpha");
    await Rule.create({ organizationId: t.orgId, name: "Theft FIR", condition: { combinator: "and", conditions: [{ field: "data.cause", operator: "eq", value: "theft" }] }, actions: [{ type: "request_documents", documents: [{ key: "fir_copy", label: "FIR copy" }] }], order: 1 });
    const id = await submitClaim(t, validClaimData({ cause: "theft", police_report: "FIR-9" }));
    const claim = (await getClaim(t.tokens.customer, id)).body.data.claim;
    expect(claim.status).toBe("info_requested");
    expect(claim.infoRequest.documents).toEqual(["fir_copy"]);
    expect(claim.requiredDocuments.some((d: { key: string; source: string }) => d.key === "fir_copy" && d.source === "rule")).toBe(true);
  });

  it("officer requests info → customer resubmits → claim returns to the same stage", async () => {
    const t = await createTenant("alpha");
    const id = await submitClaim(t);
    const ask = await act(t.tokens.officer, id, { action: "request_info", comment: "Please confirm the repair cost" });
    expect(ask.status).toBe(200);
    expect((await getClaim(t.tokens.customer, id)).body.data.claim.status).toBe("info_requested");

    // While waiting, staff cannot decide
    expect((await act(t.tokens.officer, id, { action: "approve" })).status).toBe(409);

    const resubmit = await request(app).post(`/api/claims/${id}/submit`).set(auth(t.tokens.customer)).send({ data: validClaimData({ repair_cost: 18000 }) });
    expect(resubmit.status).toBe(200);
    const claim = (await getClaim(t.tokens.officer, id)).body.data.claim;
    expect(claim.status).toBe("under_review");
    expect(claim.currentStage.key).toBe("review");
    expect(claim.amountRequested).toBe(19000);
    const changes = await AuditLog.findOne({ claimId: id, action: "claim.info_provided" });
    expect(changes!.changes.some((c) => c.field === "repair_cost")).toBe(true);
  });

  it("rejection closes the claim and records the reason", async () => {
    const t = await createTenant("alpha");
    const id = await submitClaim(t);
    expect((await act(t.tokens.officer, id, { action: "reject", comment: "no" })).status).toBe(400); // reason too short
    expect((await act(t.tokens.officer, id, { action: "reject", comment: "Policy exclusion applies" })).status).toBe(200);
    const claim = (await getClaim(t.tokens.customer, id)).body.data.claim;
    expect(claim.status).toBe("rejected");
    expect(claim.decisionReason).toBe("Policy exclusion applies");
    expect(claim.processingHours).not.toBeNull();
  });

  it("escalates overdue stages to the configured role", async () => {
    const t = await createTenant("alpha");
    const id = await submitClaim(t);
    const later = new Date(Date.now() + 25 * 3600 * 1000);
    const { escalated } = await runSlaEscalation(later);
    expect(escalated).toBe(1);
    const claim = (await getClaim(t.tokens.admin, id)).body.data.claim;
    expect(claim.currentStage.escalated).toBe(true);
    expect(claim.currentStage.assigneeRole).toBe("org_admin");
    expect(claim.priority).toBe("urgent");
    // idempotent
    expect((await runSlaEscalation(later)).escalated).toBe(0);
  });
});

describe("unauthorized approval attempts", () => {
  it("rejects approvals from the wrong role, the customer, or another organization", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");
    const id = await submitClaim(a);

    const wrongRole = await act(a.tokens.reviewer, id, { action: "approve" });
    expect(wrongRole.status).toBe(403);
    expect(wrongRole.body.message).toMatch(/claims officer/);

    expect((await act(a.tokens.admin, id, { action: "approve" })).status).toBe(403);
    expect((await act(a.tokens.customer, id, { action: "approve" })).status).toBe(403);
    expect((await act(b.tokens.officer, id, { action: "approve" })).status).toBe(404);

    const claim = (await getClaim(a.tokens.officer, id)).body.data.claim;
    expect(claim.currentStage.key).toBe("review");
    expect(claim.currentStage.approvals).toHaveLength(0);
  });

  it("parallel stage needs distinct approvers — the same reviewer cannot approve twice", async () => {
    const parallel: WorkflowDefinition = {
      stages: [testWorkflow().stages[0], { ...testWorkflow().stages[1], key: "panel", name: "Panel", requiredApprovals: 2 }],
    };
    const t = await createTenant("alpha", { workflow: parallel });
    const id = await submitClaim(t);
    await act(t.tokens.officer, id, { action: "approve" });

    expect((await act(t.tokens.reviewer, id, { action: "approve" })).status).toBe(200);
    let claim = (await getClaim(t.tokens.reviewer, id)).body.data.claim;
    expect(claim.status).toBe("pending_approval");
    expect(claim.currentStage.approvals).toHaveLength(1);

    const again = await act(t.tokens.reviewer, id, { action: "approve" });
    expect(again.status).toBe(409);

    expect((await act(t.tokens.reviewer2, id, { action: "approve" })).status).toBe(200);
    claim = (await getClaim(t.tokens.reviewer, id)).body.data.claim;
    expect(claim.status).toBe("approved");
  });

  it("cannot approve more than the payable limit or act on a closed claim", async () => {
    const t = await createTenant("alpha");
    const id = await submitClaim(t);
    await act(t.tokens.officer, id, { action: "approve" });
    const over = await act(t.tokens.reviewer, id, { action: "approve", approvedAmount: 10_000_000 });
    expect(over.status).toBe(422);
    await act(t.tokens.reviewer, id, { action: "approve" });
    expect((await act(t.tokens.reviewer2, id, { action: "approve" })).status).toBe(409);
  });
});
