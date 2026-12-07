import request from "supertest";
import { describe, expect, it } from "vitest";
import { FormVersion } from "../server/models/form.model";
import type { FormSchema, WorkflowDefinition } from "../shared/types";
import { act, app, auth, createTenant, getClaim, submitClaim, testForm, testWorkflow, validClaimData } from "./helpers/fixtures";

const PDF = Buffer.from("%PDF-1.4\n% test\n");

describe("version management — the engineering scenario", () => {
  it("in-flight claims keep their original form + workflow versions while new claims use the latest", async () => {
    const t = await createTenant("alpha");
    const oldClaim = await submitClaim(t);
    const before = (await getClaim(t.tokens.officer, oldClaim)).body.data;
    expect(before.claim.formVersion).toBe(1);
    expect(before.claim.workflowVersion).toBe(1);

    // Admin edits the published form: adds a REQUIRED field.
    const v2Form: FormSchema = testForm();
    v2Form.sections[0].fields.push({ id: "8", key: "garage_name", label: "Garage name", type: "text", required: true });
    expect((await request(app).patch(`/api/forms/${t.formId}`).set(auth(t.tokens.admin)).send({ draftSchema: v2Form })).status).toBe(200);
    expect((await request(app).post(`/api/forms/${t.formId}/publish`).set(auth(t.tokens.admin)).send({ changelog: "Garage name" })).status).toBe(201);

    // ...and the workflow: inserts a mandatory "fraud" stage before approval.
    const v2Wf: WorkflowDefinition = testWorkflow();
    v2Wf.stages.splice(1, 0, { key: "fraud", name: "Fraud check", type: "approval", assigneeRole: "reviewer", requiredApprovals: 1, slaHours: 12, allowRequestInfo: false });
    expect((await request(app).patch(`/api/workflows/${t.workflowId}`).set(auth(t.tokens.admin)).send({ draftDefinition: v2Wf })).status).toBe(200);
    expect((await request(app).post(`/api/workflows/${t.workflowId}/publish`).set(auth(t.tokens.admin)).send({})).status).toBe(201);

    // The existing claim still renders form v1 and follows workflow v1 (no fraud stage).
    const after = (await getClaim(t.tokens.officer, oldClaim)).body.data;
    expect(after.form.version).toBe(1);
    expect(after.form.definition.sections[0].fields.some((f: { key: string }) => f.key === "garage_name")).toBe(false);
    expect(after.workflow.version).toBe(1);
    await act(t.tokens.officer, oldClaim, { action: "approve" });
    const routed = (await getClaim(t.tokens.reviewer, oldClaim)).body.data.claim;
    expect(routed.currentStage.key).toBe("approval");

    // A new claim is pinned to v2: it must fill the new required field and goes through the fraud stage.
    const draft = await request(app).post("/api/claims").set(auth(t.tokens.customer)).send({ policyId: t.policyId });
    expect(draft.body.data.formVersion).toBe(2);
    const missing = await request(app).post(`/api/claims/${draft.body.data._id}/submit`).set(auth(t.tokens.customer)).send({ data: validClaimData() });
    expect(missing.status).toBe(422);
    expect(missing.body.errors.garage_name).toBeDefined();
    const ok = await request(app).post(`/api/claims/${draft.body.data._id}/submit`).set(auth(t.tokens.customer)).send({ data: validClaimData({ garage_name: "City Motors" }) });
    expect(ok.status).toBe(200);
    await act(t.tokens.officer, draft.body.data._id, { action: "approve" });
    const fresh = (await getClaim(t.tokens.reviewer, draft.body.data._id)).body.data.claim;
    expect(fresh.workflowVersion).toBe(2);
    expect(fresh.currentStage.key).toBe("fraud");
  });

  it("a draft keeps the form version it was started on even if a new version is published before submit", async () => {
    const t = await createTenant("alpha");
    const draft = await request(app).post("/api/claims").set(auth(t.tokens.customer)).send({ policyId: t.policyId });
    const v2 = testForm();
    v2.sections[0].fields.push({ id: "9", key: "extra_required", label: "Extra", type: "text", required: true });
    await request(app).patch(`/api/forms/${t.formId}`).set(auth(t.tokens.admin)).send({ draftSchema: v2 });
    await request(app).post(`/api/forms/${t.formId}/publish`).set(auth(t.tokens.admin)).send({});
    const res = await request(app).post(`/api/claims/${draft.body.data._id}/submit`).set(auth(t.tokens.customer)).send({ data: validClaimData() });
    expect(res.status).toBe(200);
  });

  it("published versions are immutable; editing only touches the draft", async () => {
    const t = await createTenant("alpha");
    const changed = testForm();
    changed.sections[0].title = "Changed title";
    await request(app).patch(`/api/forms/${t.formId}`).set(auth(t.tokens.admin)).send({ draftSchema: changed });
    const v1 = await FormVersion.findOne({ formId: t.formId, version: 1 }).lean();
    expect((v1!.definition as FormSchema).sections[0].title).toBe("Incident");
    const versions = await request(app).get(`/api/forms/${t.formId}/versions`).set(auth(t.tokens.admin));
    expect(versions.body.data).toHaveLength(1);
  });

  it("refuses to publish a form with circular dependencies", async () => {
    const t = await createTenant("alpha");
    const cyclic = testForm();
    cyclic.sections[0].fields.push(
      { id: "c1", key: "c1", label: "C1", type: "calculated", formula: "{c2} + 1" },
      { id: "c2", key: "c2", label: "C2", type: "calculated", formula: "{c1} + 1" },
    );
    await request(app).patch(`/api/forms/${t.formId}`).set(auth(t.tokens.admin)).send({ draftSchema: cyclic });
    const res = await request(app).post(`/api/forms/${t.formId}/publish`).set(auth(t.tokens.admin)).send({});
    expect(res.status).toBe(422);
    expect(res.body.errors.join(" ")).toMatch(/Circular dependency/);
  });
});

describe("document management", () => {
  it("validates file type and real content signature", async () => {
    const t = await createTenant("alpha");
    const draft = await request(app).post("/api/claims").set(auth(t.tokens.customer)).send({ policyId: t.policyId });
    const id = draft.body.data._id;

    const exe = await request(app).post(`/api/claims/${id}/documents`).set(auth(t.tokens.customer)).attach("file", Buffer.from("MZ..."), { filename: "virus.exe", contentType: "application/octet-stream" });
    expect(exe.status).toBe(400);

    const fakePdf = await request(app).post(`/api/claims/${id}/documents`).set(auth(t.tokens.customer)).attach("file", Buffer.from("not a pdf"), { filename: "report.pdf", contentType: "application/pdf" });
    expect(fakePdf.status).toBe(400);
    expect(fakePdf.body.message).toMatch(/does not match/);

    const ok = await request(app).post(`/api/claims/${id}/documents`).set(auth(t.tokens.customer)).field("docType", "licence").attach("file", PDF, { filename: "licence.pdf", contentType: "application/pdf" });
    expect(ok.status).toBe(201);
    expect(ok.body.data.status).toBe("pending");

    // UTF-8 filenames (macOS screenshots use a narrow no-break space) are stored intact
    const name = "Screenshot 2026-12-04 at 12.06.51 PM — रसीद.pdf";
    const utf8 = await request(app).post(`/api/claims/${id}/documents`).set(auth(t.tokens.customer)).attach("file", PDF, { filename: name, contentType: "application/pdf" });
    expect(utf8.status).toBe(201);
    expect(utf8.body.data.originalName).toBe(name);
  });

  it("only authorized users can download, and staff can verify with comments", async () => {
    const a = await createTenant("alpha");
    const b = await createTenant("beta");
    const draft = await request(app).post("/api/claims").set(auth(a.tokens.customer)).send({ policyId: a.policyId });
    const up = await request(app).post(`/api/claims/${draft.body.data._id}/documents`).set(auth(a.tokens.customer)).attach("file", PDF, { filename: "x.pdf", contentType: "application/pdf" });
    const docId = up.body.data._id;

    expect((await request(app).get(`/api/documents/${docId}/download`).set(auth(a.tokens.customer))).status).toBe(200);
    expect((await request(app).get(`/api/documents/${docId}/download`).set(auth(a.tokens.customer2))).status).toBe(404);
    expect((await request(app).get(`/api/documents/${docId}/download`).set(auth(b.tokens.admin))).status).toBe(404);

    expect((await request(app).patch(`/api/documents/${docId}/verify`).set(auth(a.tokens.customer)).send({ status: "verified" })).status).toBe(403);
    const verified = await request(app).patch(`/api/documents/${docId}/verify`).set(auth(a.tokens.officer)).send({ status: "verified", comment: "Matches records" });
    expect(verified.status).toBe(200);
    expect(verified.body.data.status).toBe("verified");
    expect(verified.body.data.comments[0].text).toBe("Matches records");
  });

  it("approval stages flagged requireVerifiedDocuments block approval until documents are verified", async () => {
    const wf = testWorkflow();
    wf.stages[1].requireVerifiedDocuments = true;
    const t = await createTenant("alpha", { workflow: wf, requiredDocuments: [{ key: "licence", label: "Licence" }] });
    const draft = await request(app).post("/api/claims").set(auth(t.tokens.customer)).send({ policyId: t.policyId });
    const id = draft.body.data._id;
    const up = await request(app).post(`/api/claims/${id}/documents`).set(auth(t.tokens.customer)).field("docType", "licence").attach("file", PDF, { filename: "l.pdf", contentType: "application/pdf" });
    await request(app).post(`/api/claims/${id}/submit`).set(auth(t.tokens.customer)).send({ data: validClaimData() });
    await act(t.tokens.officer, id, { action: "approve" });

    const blocked = await act(t.tokens.reviewer, id, { action: "approve" });
    expect(blocked.status).toBe(422);
    expect(blocked.body.message).toMatch(/Verify mandatory documents/);
    await request(app).patch(`/api/documents/${up.body.data._id}/verify`).set(auth(t.tokens.reviewer)).send({ status: "verified" });
    expect((await act(t.tokens.reviewer, id, { action: "approve" })).status).toBe(200);
  });
});
