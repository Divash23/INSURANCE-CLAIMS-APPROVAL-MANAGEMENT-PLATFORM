"use client";

import { useId, useState } from "react";
import { FlaskConical } from "lucide-react";
import type { RuleOutcome } from "@shared/rule-engine";
import { INSURANCE_TYPES, type InsuranceType } from "@shared/types";
import { SampleDataEditor, rowsToData, type DataRow } from "@/components/admin/sample-data-editor";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Select } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { titleCase } from "@/lib/format";
import type { ProductLite } from "./types";

/** Runs all ACTIVE rules against sample facts on the server. */
export function RuleTester({ products }: { products: ProductLite[] }) {
  const id = useId();
  const [amount, setAmount] = useState("150000");
  const [insuranceType, setInsuranceType] = useState<InsuranceType>("vehicle");
  const [productCode, setProductCode] = useState("");
  const [rows, setRows] = useState<DataRow[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RuleOutcome | null>(null);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      setResult(await api.post<RuleOutcome>("/rules/test", { amount: Number(amount) || 0, insuranceType, productCode, productId: products.find((p) => p.code === productCode)?._id, data: rowsToData(rows) }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setRunning(false);
    }
  };

  const flags = result ? Object.entries(result.flags) : [];

  return (
    <Card>
      <CardHeader title="Test rules" description="Runs every active rule, in order, against a sample claim." />
      <form onSubmit={run} className="space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <Field label="Claim amount" htmlFor={`${id}-amount`}>
            <Input id={`${id}-amount`} type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Insurance type" htmlFor={`${id}-type`}>
            <Select id={`${id}-type`} value={insuranceType} onChange={(e) => setInsuranceType(e.target.value as InsuranceType)}>
              {INSURANCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {titleCase(t)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Product" htmlFor={`${id}-product`}>
          <Select id={`${id}-product`} value={productCode} onChange={(e) => setProductCode(e.target.value)}>
            <option value="">Any / none</option>
            {products.map((p) => (
              <option key={p._id} value={p.code}>
                {p.name} ({p.code})
              </option>
            ))}
          </Select>
        </Field>
        <div>
          <p className="mb-1 text-sm font-medium">Form answers</p>
          <SampleDataEditor rows={rows} onChange={setRows} />
        </div>
        <Button type="submit" loading={running}>
          <FlaskConical className="h-4 w-4" /> Run test
        </Button>
        {error && <Alert tone="danger">{error}</Alert>}
      </form>

      {result && (
        <div className="space-y-4 border-t border-border p-4 text-sm" aria-live="polite">
          <div>
            <h4 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Matched rules ({result.matched.length})</h4>
            {result.matched.length === 0 ? (
              <p className="text-muted">No rule matched.</p>
            ) : (
              <ol className="space-y-1.5">
                {result.matched.map((m, i) => (
                  <li key={m.id ?? i} className="rounded-md bg-surface-2 px-3 py-2">
                    <p className="font-medium">{m.name}</p>
                    <p className="break-words font-mono text-xs text-muted">{m.reason}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Flags</h4>
              {flags.length ? (
                <div className="flex flex-wrap gap-1">
                  {flags.map(([k, v]) => (
                    <Badge key={k} tone="violet">
                      {k} = {String(v)}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-muted">None</p>
              )}
            </div>
            <div>
              <h4 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Priority</h4>
              {result.priority ? (
                <Badge tone={result.priority === "urgent" ? "danger" : result.priority === "high" ? "warning" : "neutral"}>{titleCase(result.priority)}</Badge>
              ) : (
                <p className="text-muted">Unchanged</p>
              )}
            </div>
          </div>
          <div>
            <h4 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Requested documents</h4>
            {result.requestedDocuments.length ? (
              <ul className="space-y-1">
                {result.requestedDocuments.map((d, i) => (
                  <li key={`${d.key}-${i}`}>
                    {d.label} <span className="font-mono text-xs text-muted">{d.key}</span> <span className="text-xs text-muted">· {d.ruleName}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">None</p>
            )}
          </div>
          {result.notes.length > 0 && (
            <div>
              <h4 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Notes</h4>
              <ul className="list-disc space-y-1 pl-4">
                {result.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
