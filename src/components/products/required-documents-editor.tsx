"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Input } from "@/components/ui";
import type { RequiredDocument } from "./types";

export const SNAKE_CASE = /^[a-z][a-z0-9_]*$/;

export function RequiredDocumentsEditor({ docs, onChange, showErrors }: { docs: RequiredDocument[]; onChange: (docs: RequiredDocument[]) => void; showErrors: boolean }) {
  const update = (i: number, patch: Partial<RequiredDocument>) => onChange(docs.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const keys = docs.map((d) => d.key);
  return (
    <div className="space-y-2">
      {docs.length === 0 && <p className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted">No documents required.</p>}
      {docs.map((doc, i) => {
        const keyError = showErrors && (!SNAKE_CASE.test(doc.key) ? "snake_case key required" : keys.indexOf(doc.key) !== i ? "Duplicate key" : null);
        const labelError = showErrors && !doc.label.trim() ? "Label required" : null;
        return (
          <div key={i} className="space-y-2 rounded-md border border-border p-3">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
              <div>
                <Input aria-label={`Document ${i + 1} key`} placeholder="doc_key" className="font-mono" value={doc.key} invalid={Boolean(keyError)} onChange={(e) => update(i, { key: e.target.value })} />
                {keyError && <p className="mt-1 text-xs text-danger">{keyError}</p>}
              </div>
              <div>
                <Input aria-label={`Document ${i + 1} label`} placeholder="Label, e.g. FIR copy" maxLength={120} value={doc.label} invalid={Boolean(labelError)} onChange={(e) => update(i, { label: e.target.value })} />
                {labelError && <p className="mt-1 text-xs text-danger">{labelError}</p>}
              </div>
              <button type="button" onClick={() => onChange(docs.filter((_, j) => j !== i))} className="justify-self-end rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Remove document ${i + 1}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <Input aria-label={`Document ${i + 1} description`} placeholder="Description (optional)" maxLength={300} value={doc.description} onChange={(e) => update(i, { description: e.target.value })} />
            <Checkbox label="Mandatory" checked={doc.mandatory} onChange={(v) => update(i, { mandatory: v })} />
          </div>
        );
      })}
      <Button type="button" size="sm" variant="secondary" disabled={docs.length >= 20} onClick={() => onChange([...docs, { key: "", label: "", description: "", mandatory: true }])}>
        <Plus className="h-3.5 w-3.5" /> Add document
      </Button>
    </div>
  );
}
