"use client";

import { Paperclip } from "lucide-react";
import { indexFields } from "@shared/form-engine";
import type { FormField, FormSchema } from "@shared/types";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import { date, money, titleCase } from "@/lib/format";
import type { ClaimDocumentRecord } from "./types";

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
}

function optionLabel(field: FormField, value: unknown): string {
  return field.options?.find((o) => o.value === String(value))?.label ?? String(value);
}

function FileLinks({ ids, documents }: { ids: unknown; documents: Map<string, ClaimDocumentRecord> }) {
  const list = Array.isArray(ids) ? ids.map(String) : [String(ids)];
  return (
    <ul className="space-y-1">
      {list.map((id) => {
        const doc = documents.get(id);
        return (
          <li key={id}>
            {doc ? (
              <a href={`/api/documents/${id}/download?inline=true`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                <Paperclip className="h-3.5 w-3.5" aria-hidden /> {doc.originalName}
              </a>
            ) : (
              <span className="text-muted">File unavailable</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ScalarValue({ field, value, currency, documents }: { field?: FormField; value: unknown; currency: string; documents: Map<string, ClaimDocumentRecord> }) {
  if (isEmpty(value)) return <span className="text-muted">—</span>;
  if (!field) return <span className="break-words">{typeof value === "object" ? JSON.stringify(value) : String(value)}</span>;
  switch (field.type) {
    case "file":
      return <FileLinks ids={value} documents={documents} />;
    case "select":
    case "radio":
      return <>{optionLabel(field, value)}</>;
    case "checkbox":
      if (typeof value === "boolean") return <>{value ? "Yes" : "No"}</>;
      return <>{(Array.isArray(value) ? value : [value]).map((v) => optionLabel(field, v)).join(", ")}</>;
    case "date":
      return <>{date(String(value))}</>;
    case "number":
    case "calculated": {
      const n = Number(value);
      if (!Number.isFinite(n)) return <>{String(value)}</>;
      return <span className="tabular">{field.isClaimAmount ? money(n, currency) : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n)}</span>;
    }
    case "textarea":
      return <span className="whitespace-pre-wrap break-words">{String(value)}</span>;
    default:
      return <span className="break-words">{typeof value === "object" ? JSON.stringify(value) : String(value)}</span>;
  }
}

/** Repeatable group → compact table, one row per item. */
function GroupTable({ field, value, currency, documents }: { field: FormField; value: unknown; currency: string; documents: Map<string, ClaimDocumentRecord> }) {
  const items = Array.isArray(value) ? (value as Array<Record<string, unknown>>) : [];
  const columns = field.fields ?? [];
  if (!items.length) return <span className="text-muted">No items</span>;
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-left text-xs">
        <thead className="bg-surface-2">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium text-muted">
              #
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" className="whitespace-nowrap px-3 py-2 font-medium text-muted">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={i} className="border-t border-border">
              <td className="tabular px-3 py-2 text-muted">{i + 1}</td>
              {columns.map((c) => (
                <td key={c.key} className="px-3 py-2 align-top">
                  <ScalarValue field={c} value={item?.[c.key]} currency={currency} documents={documents} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Read-only view of `claim.data`, labelled and ordered by the claim's pinned form version. */
export function ClaimDataView({ data, form, documents, currency }: { data: Record<string, unknown>; form: FormSchema | null; documents: ClaimDocumentRecord[]; currency: string }) {
  const docs = new Map(documents.map((d) => [d._id, d]));
  const index = form ? indexFields(form) : new Map<string, unknown>();
  const answered = Object.keys(data).filter((k) => !isEmpty(data[k]));

  if (!answered.length) {
    return (
      <Card>
        <CardHeader title="Claim details" />
        <EmptyState title="No answers yet" description="Details appear here once the claim form has been filled in." />
      </Card>
    );
  }

  const sections = (form?.sections ?? [])
    .map((s) => ({ id: s.id, title: s.title, fields: s.fields.filter((f) => !isEmpty(data[f.key])) }))
    .filter((s) => s.fields.length > 0);
  // Keys that are not part of the pinned schema (should not happen, but never hide data).
  const unknown = answered.filter((k) => !index.has(k));

  const row = (key: string, label: string, field: FormField | undefined) => (
    <div key={key} className={field?.type === "group" || field?.type === "textarea" ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 text-sm">
        {field?.type === "group" ? <GroupTable field={field} value={data[key]} currency={currency} documents={docs} /> : <ScalarValue field={field} value={data[key]} currency={currency} documents={docs} />}
      </dd>
    </div>
  );

  return (
    <Card>
      <CardHeader title="Claim details" description="Answers as submitted on the pinned form version" />
      <div className="divide-y divide-border">
        {sections.map((s) => (
          <section key={s.id} className="px-4 py-4" aria-label={s.title}>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">{s.title}</h4>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{s.fields.map((f) => row(f.key, f.label, f))}</dl>
          </section>
        ))}
        {unknown.length > 0 && (
          <section className="px-4 py-4" aria-label="Other data">
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Other</h4>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{unknown.map((k) => row(k, titleCase(k), undefined))}</dl>
          </section>
        )}
      </div>
    </Card>
  );
}
