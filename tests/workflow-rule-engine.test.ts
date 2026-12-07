import { describe, expect, it } from "vitest";
import { evaluateRules } from "../shared/rule-engine";
import type { BusinessRuleDefinition } from "../shared/types";
import { analyzeWorkflow, resolveNextStage, type ClaimContext } from "../shared/workflow-engine";
import { propertyWorkflow, travelWorkflow, vehicleWorkflow } from "../server/seed/definitions";
import { testWorkflow } from "./helpers/fixtures";

const ctx = (over: Partial<ClaimContext> = {}): ClaimContext => ({ amount: 50000, insuranceType: "vehicle", productCode: "M", priority: "normal", data: {}, flags: {}, ...over });

describe("workflow routing", () => {
  it("skips the senior stage for small claims and includes it above the threshold", () => {
    const wf = testWorkflow();
    const small = resolveNextStage(wf, 1, ctx({ amount: 50000 }));
    expect(small.kind).toBe("completed");
    const large = resolveNextStage(wf, 1, ctx({ amount: 150000 }));
    expect(large.kind === "stage" && large.stage.key).toBe("senior");
  });

  it("routes on rule-engine flags", () => {
    const next = resolveNextStage(testWorkflow(), 1, ctx({ flags: { requiresSeniorApproval: true } }));
    expect(next.kind === "stage" && next.stage.key).toBe("senior");
  });

  it("routes on submitted data (theft → parallel fraud check in motor v2)", () => {
    const theft = resolveNextStage(vehicleWorkflow(2), 0, ctx({ data: { incident_type: "theft" } }));
    expect(theft.kind === "stage" && theft.stage.key).toBe("fraud_check");
    expect(theft.kind === "stage" && theft.stage.requiredApprovals).toBe(2);
    const collision = resolveNextStage(vehicleWorkflow(2), 0, ctx({ data: { incident_type: "collision" } }));
    expect(collision.kind === "stage" && collision.stage.key).toBe("assessment");
  });

  it("auto-rejects when a stage rejection rule matches", () => {
    const r = resolveNextStage(travelWorkflow(), -1, ctx({ insuranceType: "travel", data: { claim_reason: "flight_delay", delay_hours: 3 } }));
    expect(r.kind).toBe("auto_rejected");
    const ok = resolveNextStage(propertyWorkflow(), -1, ctx({ insuranceType: "property", data: { occupancy: "owner", structural_damage: "yes" } }));
    expect(ok.kind).toBe("stage");
  });

  it("validates workflow definitions", () => {
    expect(analyzeWorkflow(vehicleWorkflow(2))).toEqual([]);
    const issues = analyzeWorkflow({
      stages: [
        { key: "a", name: "A", type: "review", assigneeRole: "claims_officer", requiredApprovals: 1, slaHours: 4, allowRequestInfo: true, entryCondition: { combinator: "and", conditions: [{ field: "amount", operator: "gt", value: 1 }] } },
        { key: "a", name: "Dup", type: "review", assigneeRole: "reviewer", requiredApprovals: 1, slaHours: 4, allowRequestInfo: true, escalateToRole: "reviewer", entryCondition: { combinator: "and", conditions: [{ field: "evil.path", operator: "eq", value: 1 }] } },
      ],
    }).map((i) => i.message);
    expect(issues.join("\n")).toMatch(/at least one approval stage/);
    expect(issues.join("\n")).toMatch(/Duplicate stage key/);
    expect(issues.join("\n")).toMatch(/first stage cannot be conditional/);
    expect(issues.join("\n")).toMatch(/unknown path "evil.path"/);
    expect(issues.join("\n")).toMatch(/same role/);
  });
});

describe("rule engine", () => {
  const rules: BusinessRuleDefinition[] = [
    { name: "Big claim", order: 1, condition: { combinator: "and", conditions: [{ field: "amount", operator: "gt", value: 200000 }] }, actions: [{ type: "require_senior_approval" }, { type: "set_flag", flag: "bigClaim", value: true }] },
    { name: "Big theft", order: 2, condition: { combinator: "and", conditions: [{ field: "flags.bigClaim", operator: "is_true" }, { field: "data.incident_type", operator: "eq", value: "theft" }] }, actions: [{ type: "request_documents", documents: [{ key: "fir_copy", label: "FIR copy" }] }, { type: "set_priority", priority: "urgent" }] },
  ];

  it("requires senior approval when the amount exceeds the configured threshold", () => {
    expect(evaluateRules(rules, ctx({ amount: 250000 })).flags.requiresSeniorApproval).toBe(true);
    expect(evaluateRules(rules, ctx({ amount: 150000 })).flags.requiresSeniorApproval).toBeUndefined();
  });

  it("requests additional documents when conditions are met, and later rules see earlier flags", () => {
    const out = evaluateRules(rules, ctx({ amount: 250000, data: { incident_type: "theft" } }));
    expect(out.requestedDocuments.map((d) => d.key)).toEqual(["fir_copy"]);
    expect(out.priority).toBe("urgent");
    expect(out.matched.map((m) => m.name)).toEqual(["Big claim", "Big theft"]);
  });
});
