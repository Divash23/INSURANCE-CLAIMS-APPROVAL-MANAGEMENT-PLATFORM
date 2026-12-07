"use client";

import { useId, useState } from "react";
import { CheckCircle2, CircleSlash, Play, XCircle } from "lucide-react";
import { INSURANCE_TYPES, type InsuranceType } from "@shared/types";
import { SampleDataEditor, rowsToData, type DataRow } from "@/components/admin/sample-data-editor";
import { Alert, Badge, Button, Card, CardHeader, Checkbox, Field, Input, Select, cn } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { titleCase } from "@/lib/format";
import type { SimulationResult } from "./types";
import { ROLE_SHORT } from "./types";

/**
 * Dry-runs the saved draft (or published version) on the server with sample claim facts
 * and reports which stages would apply.
 */
export function WorkflowSimulator({
  workflowId,
  dirty,
  hasPublished,
  fieldKeys,
  onResult,
}: {
  workflowId: string;
  dirty: boolean;
  hasPublished: boolean;
  fieldKeys: string[];
  onResult: (result: SimulationResult | null, source: "draft" | "published") => void;
}) {
  const id = useId();
  const [amount, setAmount] = useState("250000");
  const [insuranceType, setInsuranceType] = useState<InsuranceType>("vehicle");
  const [senior, setSenior] = useState(false);
  const [source, setSource] = useState<"draft" | "published">("draft");
  const [rows, setRows] = useState<DataRow[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimulationResult | null>(null);

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.post<SimulationResult>(`/workflows/${workflowId}/simulate`, {
        amount: Number(amount) || 0,
        insuranceType,
        data: rowsToData(rows),
        flags: senior ? { requiresSeniorApproval: true } : {},
        source,
      });
      setResult(res);
      onResult(res, source);
    } catch (err) {
      setError(errorText(err));
      setResult(null);
      onResult(null, source);
    } finally {
      setRunning(false);
    }
  };

  const first = result?.firstStage;

  return (
    <Card>
      <CardHeader title="Simulator" description="Test which stages a claim would pass through. Results are highlighted on the diagram." />
      <div className="space-y-4 p-4">
        {dirty && source === "draft" && <Alert tone="warning">The simulator runs the saved draft — save your changes first to include them.</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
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
          <Field label="Definition" htmlFor={`${id}-src`}>
            <Select id={`${id}-src`} value={source} onChange={(e) => setSource(e.target.value as "draft" | "published")}>
              <option value="draft">Saved draft</option>
              <option value="published" disabled={!hasPublished}>
                Latest published version
              </option>
            </Select>
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox label="Rule flag: requires senior approval" checked={senior} onChange={setSenior} />
          </div>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium">Form answers</p>
          <SampleDataEditor rows={rows} onChange={setRows} suggestions={fieldKeys} />
        </div>
        <Button onClick={run} loading={running}>
          <Play className="h-4 w-4" /> Run simulation
        </Button>

        {error && <Alert tone="danger">{error}</Alert>}

        {result && (
          <div className="space-y-3" aria-live="polite">
            {first?.kind === "auto_rejected" ? (
              <Alert tone="danger" title={`Auto-rejected at "${first.stage.name}"`}>
                {first.reason}
              </Alert>
            ) : first?.kind === "stage" ? (
              <Alert tone="success" title={`Claim would start at "${first.stage.name}"`} />
            ) : (
              <Alert tone="info" title="No stage applies — the claim would be approved immediately" />
            )}
            <ol className="space-y-1.5">
              {result.route.map((r, i) => {
                const rejectedHere = first?.kind === "auto_rejected" && first.stage.key === r.key;
                return (
                  <li key={r.key} className={cn("flex items-center gap-2 rounded-md border px-3 py-2 text-sm", r.applies ? "border-border" : "border-dashed border-border text-muted")}>
                    {rejectedHere ? <XCircle className="h-4 w-4 shrink-0 text-danger" /> : r.applies ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <CircleSlash className="h-4 w-4 shrink-0" />}
                    <span className="min-w-0 flex-1 truncate">
                      {i + 1}. {r.name} <span className="text-xs text-muted">· {ROLE_SHORT[r.role]}</span>
                    </span>
                    <Badge tone={rejectedHere ? "danger" : r.applies ? "success" : "neutral"}>{rejectedHere ? "Auto-reject" : r.applies ? "Applies" : "Skipped"}</Badge>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    </Card>
  );
}
