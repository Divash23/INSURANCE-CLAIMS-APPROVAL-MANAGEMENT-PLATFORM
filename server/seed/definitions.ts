import type { FormField, FormSchema, WorkflowDefinition, WorkflowStage } from "../../shared/types";

/**
 * Seed definitions for the demo. Every claim form here is plain JSON produced the same way the
 * drag-and-drop builder produces it — there is no product-specific form code anywhere.
 */

let counter = 0;
const id = () => `f${++counter}`;
const yesNo = [
  { label: "Yes", value: "yes" },
  { label: "No", value: "no" },
];
const when = (field: string, operator: "eq" | "in" | "gt", value: string | number | string[]) => ({
  combinator: "and" as const,
  conditions: [{ field, operator, value }],
});
const field = (f: Omit<FormField, "id">): FormField => ({ id: id(), ...f });
const declaration = () =>
  field({ key: "declaration", label: "I declare that the information provided is true and complete", type: "checkbox", required: true });
const photos = (key: string, label: string) =>
  field({ key, label, type: "file", validation: { maxFiles: 5, allowedFileTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"], maxFileSizeMB: 5 } });

// ---------------------------------------------------------------- Vehicle
export function vehicleForm(version: 1 | 2 = 1): FormSchema {
  const incidentFields: FormField[] = [
    field({ key: "incident_date", label: "Date of incident", type: "date", required: true, validation: { maxDate: "today" } }),
    field({
      key: "incident_type",
      label: "What happened?",
      type: "select",
      required: true,
      options: [
        { label: "Collision", value: "collision" },
        { label: "Theft", value: "theft" },
        { label: "Fire", value: "fire" },
        { label: "Flood / natural calamity", value: "flood" },
        { label: "Vandalism", value: "vandalism" },
      ],
    }),
    field({ key: "incident_location", label: "Location", type: "text", required: true, validation: { maxLength: 200 } }),
    field({ key: "description", label: "Describe the incident", type: "textarea", required: true, validation: { minLength: 20, maxLength: 2000 } }),
    field({ key: "police_report_filed", label: "Was a police report (FIR) filed?", type: "radio", required: true, options: yesNo, requiredWhen: when("incident_type", "in", ["theft", "vandalism"]) }),
    field({ key: "fir_number", label: "FIR number", type: "text", visibleWhen: when("police_report_filed", "eq", "yes"), requiredWhen: when("police_report_filed", "eq", "yes"), validation: { pattern: "[A-Z0-9/-]{4,30}", patternMessage: "Use letters, digits, / or -" } }),
  ];
  if (version === 2) {
    incidentFields.push(
      field({ key: "third_party_involved", label: "Was another vehicle / third party involved?", type: "radio", options: yesNo, visibleWhen: when("incident_type", "eq", "collision"), requiredWhen: when("incident_type", "eq", "collision") }),
      field({ key: "third_party_insurer", label: "Third party's insurer", type: "text", visibleWhen: when("third_party_involved", "eq", "yes") }),
    );
  }
  return {
    sections: [
      { id: "s-incident", title: "Incident details", fields: incidentFields },
      {
        id: "s-vehicle",
        title: "Vehicle",
        fields: [
          field({ key: "registration_number", label: "Registration number", type: "text", required: true, placeholder: "MH12AB1234", validation: { pattern: "[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}", patternMessage: "Format like MH12AB1234" } }),
          field({ key: "vehicle_make", label: "Make & model", type: "text", required: true }),
          field({ key: "vehicle_year", label: "Year of manufacture", type: "number", required: true, validation: { integer: true, min: 1990, max: 2026 } }),
          field({ key: "vehicle_drivable", label: "The vehicle is still drivable", type: "checkbox" }),
        ],
      },
      {
        id: "s-injuries",
        title: "Injuries",
        description: "Only asked for collisions",
        visibleWhen: when("incident_type", "eq", "collision"),
        fields: [
          field({ key: "injuries_involved", label: "Was anyone injured?", type: "radio", required: true, options: yesNo }),
          field({
            key: "injured_persons",
            label: "Injured persons",
            type: "group",
            visibleWhen: when("injuries_involved", "eq", "yes"),
            requiredWhen: when("injuries_involved", "eq", "yes"),
            minItems: 0,
            maxItems: 6,
            fields: [
              field({ key: "person_name", label: "Name", type: "text", required: true }),
              field({ key: "injury_severity", label: "Severity", type: "select", required: true, options: [{ label: "Minor", value: "minor" }, { label: "Major", value: "major" }] }),
              field({ key: "hospital_bill", label: "Hospital bill", type: "number", validation: { min: 0 } }),
            ],
          }),
        ],
      },
      {
        id: "s-amount",
        title: "Claim amount",
        fields: [
          field({ key: "repair_estimate", label: "Repair estimate", type: "number", required: true, validation: { min: 0 } }),
          field({ key: "towing_cost", label: "Towing cost", type: "number", validation: { min: 0, max: 50000 } }),
          field({ key: "medical_total", label: "Medical expenses (calculated)", type: "calculated", formula: "sum({injured_persons.hospital_bill})" }),
          field({ key: "total_claim_amount", label: "Total claim amount", type: "calculated", formula: "{repair_estimate} + {towing_cost} + {medical_total}", isClaimAmount: true, validation: { min: 1 } }),
          photos("damage_photos", "Photos of the damage"),
          declaration(),
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------- Property
export function propertyForm(): FormSchema {
  return {
    sections: [
      {
        id: "s-event",
        title: "Loss event",
        fields: [
          field({ key: "incident_date", label: "Date of loss", type: "date", required: true, validation: { maxDate: "today" } }),
          field({ key: "cause", label: "Cause of loss", type: "select", required: true, options: [{ label: "Fire", value: "fire" }, { label: "Flood", value: "flood" }, { label: "Burglary", value: "burglary" }, { label: "Storm", value: "storm" }, { label: "Earthquake", value: "earthquake" }] }),
          field({ key: "property_address", label: "Property address", type: "textarea", required: true }),
          field({ key: "occupancy", label: "You are the…", type: "radio", required: true, options: [{ label: "Owner", value: "owner" }, { label: "Tenant", value: "tenant" }] }),
          field({ key: "fire_brigade_report", label: "Fire brigade report number", type: "text", visibleWhen: when("cause", "eq", "fire"), requiredWhen: when("cause", "eq", "fire") }),
        ],
      },
      {
        id: "s-damage",
        title: "Damage",
        fields: [
          field({
            key: "damaged_items",
            label: "Damaged contents",
            type: "group",
            minItems: 1,
            maxItems: 20,
            required: true,
            fields: [
              field({ key: "item_name", label: "Item", type: "text", required: true }),
              field({ key: "category", label: "Category", type: "select", required: true, options: [{ label: "Electronics", value: "electronics" }, { label: "Furniture", value: "furniture" }, { label: "Jewellery", value: "jewellery" }, { label: "Other", value: "other" }] }),
              field({ key: "estimated_value", label: "Estimated value", type: "number", required: true, validation: { min: 0 } }),
            ],
          }),
          field({ key: "structural_damage", label: "Is there structural damage to the building?", type: "radio", required: true, options: yesNo }),
          field({ key: "structural_estimate", label: "Structural repair estimate", type: "number", visibleWhen: when("structural_damage", "eq", "yes"), requiredWhen: when("structural_damage", "eq", "yes"), validation: { min: 0 } }),
          field({ key: "total_claim_amount", label: "Total claim amount", type: "calculated", formula: "sum({damaged_items.estimated_value}) + {structural_estimate}", isClaimAmount: true, validation: { min: 1 } }),
          photos("damage_photos", "Photos of the damage"),
          declaration(),
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------- Travel (branching by claim reason)
export function travelForm(): FormSchema {
  return {
    sections: [
      {
        id: "s-trip",
        title: "Trip",
        fields: [
          field({ key: "destination_country", label: "Destination country", type: "text", required: true }),
          field({ key: "trip_start", label: "Trip start", type: "date", required: true }),
          field({ key: "trip_end", label: "Trip end", type: "date", required: true }),
          field({ key: "incident_date", label: "Date of the event", type: "date", required: true, validation: { maxDate: "today" } }),
          field({ key: "claim_reason", label: "What are you claiming for?", type: "radio", required: true, options: [{ label: "Medical emergency", value: "medical" }, { label: "Lost / delayed baggage", value: "baggage_loss" }, { label: "Trip cancellation", value: "trip_cancellation" }, { label: "Flight delay", value: "flight_delay" }] }),
        ],
      },
      {
        id: "s-medical",
        title: "Medical emergency",
        visibleWhen: when("claim_reason", "eq", "medical"),
        fields: [
          field({ key: "hospital_name", label: "Hospital name", type: "text", required: true }),
          field({ key: "diagnosis", label: "Diagnosis", type: "textarea", required: true }),
          field({ key: "medical_expenses", label: "Medical expenses", type: "number", required: true, validation: { min: 1 } }),
        ],
      },
      {
        id: "s-baggage",
        title: "Baggage",
        visibleWhen: when("claim_reason", "eq", "baggage_loss"),
        fields: [
          field({ key: "airline", label: "Airline", type: "text", required: true }),
          field({ key: "pir_number", label: "Property Irregularity Report (PIR) number", type: "text" }),
          field({ key: "baggage_items", label: "Lost items", type: "group", required: true, minItems: 1, maxItems: 15, fields: [field({ key: "item", label: "Item", type: "text", required: true }), field({ key: "value", label: "Value", type: "number", required: true, validation: { min: 0 } })] }),
        ],
      },
      {
        id: "s-cancel",
        title: "Cancellation",
        visibleWhen: when("claim_reason", "eq", "trip_cancellation"),
        fields: [
          field({ key: "cancellation_reason", label: "Reason for cancellation", type: "select", required: true, options: [{ label: "Illness", value: "illness" }, { label: "Family emergency", value: "family_emergency" }, { label: "Visa rejection", value: "visa_rejection" }, { label: "Other", value: "other" }] }),
          field({ key: "non_refundable_amount", label: "Non-refundable bookings", type: "number", required: true, validation: { min: 1 } }),
        ],
      },
      {
        id: "s-delay",
        title: "Flight delay",
        visibleWhen: when("claim_reason", "eq", "flight_delay"),
        fields: [
          field({ key: "delay_hours", label: "Delay (hours)", type: "number", required: true, validation: { min: 0, max: 96 } }),
          field({ key: "delay_expenses", label: "Expenses due to delay", type: "number", required: true, validation: { min: 0 } }),
        ],
      },
      {
        id: "s-total",
        title: "Summary",
        fields: [
          field({ key: "total_claim_amount", label: "Total claim amount", type: "calculated", formula: "{medical_expenses} + sum({baggage_items.value}) + {non_refundable_amount} + {delay_expenses}", isClaimAmount: true, validation: { min: 1 } }),
          photos("supporting_receipts", "Receipts / supporting proof"),
          declaration(),
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------- Health
export function healthForm(): FormSchema {
  return {
    sections: [
      {
        id: "s-patient",
        title: "Patient",
        fields: [
          field({ key: "patient_name", label: "Patient name", type: "text", required: true }),
          field({ key: "relationship", label: "Relationship to policyholder", type: "select", required: true, options: [{ label: "Self", value: "self" }, { label: "Spouse", value: "spouse" }, { label: "Child", value: "child" }, { label: "Parent", value: "parent" }] }),
          field({ key: "incident_date", label: "Admission date", type: "date", required: true, validation: { maxDate: "today" } }),
          field({ key: "discharge_date", label: "Discharge date", type: "date", validation: { maxDate: "today" } }),
          field({ key: "hospital_name", label: "Hospital", type: "text", required: true }),
          field({ key: "treatment_type", label: "Treatment", type: "radio", required: true, options: [{ label: "Hospitalisation", value: "hospitalisation" }, { label: "Day-care procedure", value: "daycare" }, { label: "Surgery", value: "surgery" }] }),
          field({ key: "surgery_name", label: "Surgery performed", type: "text", visibleWhen: when("treatment_type", "eq", "surgery"), requiredWhen: when("treatment_type", "eq", "surgery") }),
        ],
      },
      {
        id: "s-bills",
        title: "Bills",
        fields: [
          field({ key: "bills", label: "Bills", type: "group", required: true, minItems: 1, maxItems: 20, fields: [field({ key: "bill_type", label: "Type", type: "select", required: true, options: [{ label: "Room", value: "room" }, { label: "Pharmacy", value: "pharmacy" }, { label: "Diagnostics", value: "diagnostics" }, { label: "Doctor fees", value: "doctor" }] }), field({ key: "amount", label: "Amount", type: "number", required: true, validation: { min: 0 } })] }),
          field({ key: "copay_percent", label: "Co-pay %", type: "number", validation: { min: 0, max: 50 }, helpText: "As per your policy schedule" }),
          field({ key: "total_claim_amount", label: "Claimable amount", type: "calculated", formula: "round(sum({bills.amount}) * (100 - {copay_percent}) / 100)", isClaimAmount: true, validation: { min: 1 } }),
          photos("hospital_bills", "Hospital bills"),
          declaration(),
        ],
      },
    ],
  };
}

export const FORM_BUILDERS = { vehicle: vehicleForm, property: propertyForm, travel: travelForm, health: healthForm } as const;

// ---------------------------------------------------------------- Workflows
const stage = (s: Partial<WorkflowStage> & Pick<WorkflowStage, "key" | "name" | "type" | "assigneeRole">): WorkflowStage => ({
  requiredApprovals: 1,
  slaHours: 48,
  allowRequestInfo: true,
  ...s,
});

const seniorApproval = (threshold: number) =>
  stage({
    key: "senior_approval",
    name: "Senior approval",
    type: "approval",
    assigneeRole: "org_admin",
    slaHours: 48,
    entryCondition: {
      combinator: "or",
      conditions: [
        { field: "amount", operator: "gt", value: threshold },
        { field: "flags.requiresSeniorApproval", operator: "is_true" },
      ],
    },
  });

export function vehicleWorkflow(version: 1 | 2 = 1): WorkflowDefinition {
  const stages: WorkflowStage[] = [
    stage({ key: "initial_review", name: "Initial review", type: "review", assigneeRole: "claims_officer", slaHours: 24, escalateToRole: "org_admin" }),
  ];
  if (version === 2) {
    // v2 adds a parallel fraud check for thefts: two different reviewers must sign off.
    stages.push(stage({ key: "fraud_check", name: "Fraud check (parallel)", type: "approval", assigneeRole: "reviewer", requiredApprovals: 2, slaHours: 36, entryCondition: { combinator: "and", conditions: [{ field: "data.incident_type", operator: "eq", value: "theft" }] } }));
  }
  stages.push(
    stage({ key: "assessment", name: "Damage assessment", type: "approval", assigneeRole: "reviewer", slaHours: 48, escalateToRole: "org_admin", requireVerifiedDocuments: true }),
    seniorApproval(200000),
  );
  return { stages };
}

export function propertyWorkflow(): WorkflowDefinition {
  return {
    stages: [
      stage({
        key: "intake_review",
        name: "Intake review",
        type: "review",
        assigneeRole: "claims_officer",
        slaHours: 24,
        escalateToRole: "org_admin",
        autoRejectWhen: { combinator: "and", conditions: [{ field: "data.occupancy", operator: "eq", value: "tenant" }, { field: "data.structural_damage", operator: "eq", value: "yes" }] },
        autoRejectReason: "Structural damage is covered under the owner's policy, not the tenant's contents cover",
      }),
      stage({ key: "surveyor_review", name: "Surveyor assessment", type: "approval", assigneeRole: "reviewer", slaHours: 72, escalateToRole: "org_admin" }),
      seniorApproval(500000),
    ],
  };
}

export function travelWorkflow(): WorkflowDefinition {
  return {
    stages: [
      stage({
        key: "document_check",
        name: "Document check",
        type: "review",
        assigneeRole: "claims_officer",
        slaHours: 12,
        escalateToRole: "reviewer",
        autoRejectWhen: { combinator: "and", conditions: [{ field: "data.claim_reason", operator: "eq", value: "flight_delay" }, { field: "data.delay_hours", operator: "lt", value: 6 }] },
        autoRejectReason: "Flight delays under 6 hours are not covered",
      }),
      stage({ key: "claim_approval", name: "Claim approval", type: "approval", assigneeRole: "reviewer", slaHours: 24, escalateToRole: "org_admin" }),
      seniorApproval(150000),
    ],
  };
}

export function healthWorkflow(): WorkflowDefinition {
  return {
    stages: [
      stage({ key: "pre_auth_review", name: "Pre-authorisation review", type: "review", assigneeRole: "claims_officer", slaHours: 12, escalateToRole: "org_admin" }),
      stage({ key: "medical_review", name: "Medical review", type: "approval", assigneeRole: "reviewer", slaHours: 24, requireVerifiedDocuments: true }),
      stage({ key: "panel_review", name: "Medical panel (2 approvers)", type: "approval", assigneeRole: "reviewer", requiredApprovals: 2, slaHours: 48, entryCondition: { combinator: "and", conditions: [{ field: "amount", operator: "gt", value: 300000 }] } }),
      seniorApproval(500000),
    ],
  };
}

export const WORKFLOW_BUILDERS = { vehicle: vehicleWorkflow, property: propertyWorkflow, travel: travelWorkflow, health: healthWorkflow } as const;
