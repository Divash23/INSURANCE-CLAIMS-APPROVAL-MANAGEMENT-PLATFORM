import PDFDocument from "pdfkit";
import type { Writable } from "node:stream";
import { indexFields } from "../../shared/form-engine";
import type { FormSchema } from "../../shared/types";

type ClaimLike = Record<string, unknown> & {
  claimNumber: string;
  data?: Record<string, unknown>;
  stageHistory?: Array<Record<string, unknown>>;
};

function display(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) return value.map(display).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Generates a claim summary PDF, labelling answers with the PINNED form version's field labels. */
export function renderClaimPdf(claim: ClaimLike, formDefinition: unknown, out: Writable) {
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  doc.pipe(out);
  const labels = formDefinition ? indexFields(formDefinition as FormSchema) : new Map();
  const product = (claim.product ?? {}) as Record<string, unknown>;

  doc.fontSize(18).text(`Claim ${claim.claimNumber}`, { continued: false });
  doc.moveDown(0.3).fontSize(10).fillColor("#555").text(`Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC • Demo data`);
  doc.moveDown().fillColor("#000");

  const summary: Array<[string, unknown]> = [
    ["Status", claim.status],
    ["Customer", claim.customerName],
    ["Policy", claim.policyNumber],
    ["Product", `${product.name ?? ""} (${product.type ?? ""})`],
    ["Requested", `${claim.currency} ${claim.amountRequested}`],
    ["Approved", claim.amountApproved === null ? "—" : `${claim.currency} ${claim.amountApproved}`],
    ["Form version", `v${claim.formVersion}`],
    ["Workflow version", claim.workflowVersion ? `v${claim.workflowVersion}` : "—"],
    ["Submitted", claim.submittedAt ? new Date(claim.submittedAt as string).toISOString().slice(0, 10) : "—"],
    ["Decision", claim.decisionReason || "—"],
  ];
  doc.fontSize(12).text("Summary", { underline: true }).moveDown(0.3).fontSize(10);
  for (const [k, v] of summary) doc.text(`${k}: ${display(v)}`);

  doc.moveDown().fontSize(12).text("Claim details", { underline: true }).moveDown(0.3).fontSize(10);
  for (const [key, value] of Object.entries(claim.data ?? {})) {
    const label = labels.get(key)?.field.label ?? key;
    if (Array.isArray(value) && value.every((v) => v && typeof v === "object")) {
      doc.text(`${label}:`);
      value.forEach((item, i) => doc.text(`   #${i + 1} ${Object.entries(item as Record<string, unknown>).map(([k, v]) => `${labels.get(k)?.field.label ?? k}: ${display(v)}`).join(" | ")}`));
    } else {
      doc.text(`${label}: ${display(value)}`);
    }
  }

  doc.moveDown().fontSize(12).text("Workflow history", { underline: true }).moveDown(0.3).fontSize(10);
  for (const h of claim.stageHistory ?? []) {
    doc.text(`${display(h.name)} — ${display(h.outcome)} by ${display(h.actorName)}${h.comment ? ` ("${display(h.comment)}")` : ""}`);
  }
  doc.end();
}
