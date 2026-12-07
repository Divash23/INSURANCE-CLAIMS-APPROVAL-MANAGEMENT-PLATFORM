import { describe, expect, it } from "vitest";
import { analyzeFormSchema, evaluateForm, validateSubmission } from "../shared/form-engine";
import { parseExpression, safeCompute } from "../shared/expression";
import type { FormField, FormSchema } from "../shared/types";
import { travelForm, vehicleForm } from "../server/seed/definitions";
import { testForm, validClaimData } from "./helpers/fixtures";

const single = (fields: FormField[]): FormSchema => ({ sections: [{ id: "s", title: "S", fields }] });

describe("conditional form logic", () => {
  it("shows a field only when its visibility condition matches", () => {
    const schema = testForm();
    expect(evaluateForm(schema, validClaimData()).fieldState.police_report.visible).toBe(false);
    expect(evaluateForm(schema, validClaimData({ cause: "theft" })).fieldState.police_report.visible).toBe(true);
  });

  it("makes a field required only when its requiredWhen condition matches", () => {
    const schema = testForm();
    const theft = validateSubmission(schema, validClaimData({ cause: "theft" }));
    expect(theft.valid).toBe(false);
    expect(theft.errors.police_report).toMatch(/required/);
    expect(validateSubmission(schema, validClaimData({ cause: "theft", police_report: "FIR-123" })).valid).toBe(true);
  });

  it("drops answers of hidden fields so abandoned branches are never stored", () => {
    const result = validateSubmission(testForm(), validClaimData({ cause: "accident", police_report: "SHOULD-BE-DROPPED" }));
    expect(result.valid).toBe(true);
    expect(result.data.police_report).toBeUndefined();
  });

  it("recomputes calculated fields and ignores the value sent by the client", () => {
    const result = validateSubmission(testForm(), validClaimData({ repair_cost: 20000, extra_cost: 1000, total: 999999999 }));
    expect(result.data.total).toBe(21000);
    expect(result.claimAmount).toBe(21000);
  });

  it("drops unknown keys", () => {
    const result = validateSubmission(testForm(), { ...validClaimData(), isAdmin: true, __proto__x: 1 });
    expect(result.data).not.toHaveProperty("isAdmin");
  });

  it("branches whole sections on previous answers (travel form)", () => {
    const form = travelForm();
    const medical = evaluateForm(form, { claim_reason: "medical" });
    expect(medical.visibleSections).toContain("s-medical");
    expect(medical.visibleSections).not.toContain("s-baggage");
    const baggage = evaluateForm(form, { claim_reason: "baggage_loss" });
    expect(baggage.visibleSections).toContain("s-baggage");
    expect(baggage.fieldState.medical_expenses.visible).toBe(false);
  });

  it("validates repeatable groups item by item and aggregates them in formulas", () => {
    const schema = vehicleForm(1);
    const data = {
      incident_date: "2026-11-01",
      incident_type: "collision",
      incident_location: "Ring road",
      description: "Rear-ended at a signal by a delivery van, bumper damaged",
      police_report_filed: "no",
      registration_number: "MH12AB1234",
      vehicle_make: "Hatchback",
      vehicle_year: 2020,
      injuries_involved: "yes",
      injured_persons: [{ person_name: "A", injury_severity: "minor", hospital_bill: 4000 }, { person_name: "", injury_severity: "major", hospital_bill: 6000 }],
      repair_estimate: 30000,
      declaration: true,
    };
    const invalid = validateSubmission(schema, data);
    expect(invalid.errors["injured_persons[1].person_name"]).toMatch(/required/);
    const fixed = validateSubmission(schema, { ...data, injured_persons: [data.injured_persons[0], { ...data.injured_persons[1], person_name: "B" }] });
    expect(fixed.valid).toBe(true);
    expect(fixed.data.medical_total).toBe(10000);
    expect(fixed.claimAmount).toBe(40000);
  });
});

describe("backend value validation", () => {
  it("rejects wrong types, out-of-range numbers, bad options, future dates and patterns", () => {
    const schema = single([
      { id: "a", key: "age", label: "Age", type: "number", validation: { min: 18, max: 80, integer: true } },
      { id: "b", key: "kind", label: "Kind", type: "select", options: [{ label: "A", value: "a" }] },
      { id: "c", key: "when", label: "When", type: "date", validation: { maxDate: "today" } },
      { id: "d", key: "reg", label: "Reg", type: "text", validation: { pattern: "[A-Z]{2}[0-9]{2}", patternMessage: "Bad reg" } },
    ]);
    const result = validateSubmission(schema, { age: "17.5", kind: "z", when: "2999-01-01", reg: "ab12" });
    expect(result.errors.age).toBeDefined();
    expect(result.errors.kind).toMatch(/invalid option/);
    expect(result.errors.when).toMatch(/future/);
    expect(result.errors.reg).toBe("Bad reg");
  });

  it("requires a mandatory declaration checkbox to be ticked", () => {
    const result = validateSubmission(testForm(), validClaimData({ declaration: false }));
    expect(result.errors.declaration).toMatch(/checked/);
  });
});

describe("schema analysis (builder safety)", () => {
  it("accepts every seeded form", () => {
    expect(analyzeFormSchema(vehicleForm(2))).toEqual([]);
    expect(analyzeFormSchema(travelForm())).toEqual([]);
  });

  it("detects circular dependencies between visibility rules", () => {
    const schema = single([
      { id: "a", key: "a", label: "A", type: "text", visibleWhen: { combinator: "and", conditions: [{ field: "b", operator: "is_not_empty" }] } },
      { id: "b", key: "b", label: "B", type: "text", visibleWhen: { combinator: "and", conditions: [{ field: "a", operator: "is_not_empty" }] } },
    ]);
    expect(analyzeFormSchema(schema).some((i) => /Circular dependency/.test(i.message))).toBe(true);
  });

  it("detects circular dependencies between calculated fields", () => {
    const schema = single([
      { id: "x", key: "x", label: "X", type: "calculated", formula: "{y} + 1" },
      { id: "y", key: "y", label: "Y", type: "calculated", formula: "{x} * 2" },
    ]);
    expect(analyzeFormSchema(schema).some((i) => /Circular dependency/.test(i.message))).toBe(true);
  });

  it("rejects unknown references, self references, duplicate keys and non-numeric formula inputs", () => {
    const schema = single([
      { id: "1", key: "name", label: "Name", type: "text", visibleWhen: { combinator: "and", conditions: [{ field: "ghost", operator: "eq", value: 1 }] } },
      { id: "2", key: "dup", label: "Dup", type: "text" },
      { id: "2b", key: "dup", label: "Dup again", type: "text" },
      { id: "3", key: "self", label: "Self", type: "text", requiredWhen: { combinator: "and", conditions: [{ field: "self", operator: "is_empty" }] } },
      { id: "4", key: "calc", label: "Calc", type: "calculated", formula: "{name} + 1" },
    ]);
    const messages = analyzeFormSchema(schema).map((i) => i.message).join("\n");
    expect(messages).toMatch(/unknown field "ghost"/);
    expect(messages).toMatch(/Duplicate field key "dup"/);
    expect(messages).toMatch(/cannot depend on itself/);
    expect(messages).toMatch(/non-numeric field/);
  });

  it("only allows sections to branch on answers from earlier sections", () => {
    const schema: FormSchema = {
      sections: [
        { id: "s1", title: "First", visibleWhen: { combinator: "and", conditions: [{ field: "later", operator: "eq", value: "x" }] }, fields: [{ id: "1", key: "early", label: "Early", type: "text" }] },
        { id: "s2", title: "Second", fields: [{ id: "2", key: "later", label: "Later", type: "text" }] },
      ],
    };
    expect(analyzeFormSchema(schema).some((i) => /previous sections/.test(i.message))).toBe(true);
  });
});

describe("safe formula engine", () => {
  it("evaluates arithmetic with precedence and whitelisted functions", () => {
    expect(safeCompute("{a} + {b} * 2", { a: 1, b: 3 })).toBe(7);
    expect(safeCompute("round(({a} + {b}) / 3, 2)", { a: 1, b: 1 })).toBe(0.67);
    expect(safeCompute("max({a}, 10) - min(1, 2)", { a: 4 })).toBe(9);
    expect(safeCompute("{a} / 0", { a: 4 })).toBe(0);
  });

  it("never executes code — unknown functions and JavaScript syntax are rejected", () => {
    expect(() => parseExpression("constructor('return 1')()")).toThrow();
    expect(() => parseExpression("process.exit(1)")).toThrow();
    expect(() => parseExpression("{a}; drop")).toThrow();
    expect(safeCompute("this.constructor", {})).toBeNull();
  });
});
