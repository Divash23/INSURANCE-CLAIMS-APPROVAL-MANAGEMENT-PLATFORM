"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/ui";

export interface DataRow {
  key: string;
  value: string;
}

/** "42" → 42, "true" → true, anything else stays a string. */
export function rowsToData(rows: DataRow[]): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const { key, value } of rows) {
    const k = key.trim();
    if (!k) continue;
    const v = value.trim();
    out[k] = v === "true" ? true : v === "false" ? false : v !== "" && !Number.isNaN(Number(v)) ? Number(v) : v;
  }
  return out;
}

/** Key/value rows for sample form answers (`data.<key>`) used by simulators. */
export function SampleDataEditor({ rows, onChange, suggestions = [] }: { rows: DataRow[]; onChange: (rows: DataRow[]) => void; suggestions?: string[] }) {
  const listId = "sample-data-keys";
  return (
    <div className="space-y-2">
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            aria-label={`Answer key ${i + 1}`}
            placeholder="field_key"
            className="font-mono"
            list={suggestions.length ? listId : undefined}
            value={row.key}
            onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, key: e.target.value } : r)))}
          />
          <Input aria-label={`Answer value ${i + 1}`} placeholder="value" value={row.value} onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))} />
          <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="shrink-0 rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label="Remove answer">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange([...rows, { key: "", value: "" }])}>
        <Plus className="h-3.5 w-3.5" /> Add answer
      </Button>
    </div>
  );
}
