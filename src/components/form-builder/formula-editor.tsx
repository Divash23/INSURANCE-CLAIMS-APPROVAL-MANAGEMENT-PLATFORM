"use client";

import { useId, useMemo } from "react";
import { parseExpression } from "@shared/expression";
import type { FormField, FormSchema } from "@shared/types";
import { Label, Textarea } from "@/components/ui";

/** Formula input with inline syntax check and clickable references to numeric fields. */
export function FormulaEditor({ schema, field, parent, onChange }: { schema: FormSchema; field: FormField; parent?: FormField; onChange: (formula: string) => void }) {
  const id = useId();
  const formula = field.formula ?? "";

  const error = useMemo(() => {
    if (!formula.trim()) return "Enter a formula";
    try {
      parseExpression(formula);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "Invalid formula";
    }
  }, [formula]);

  const refs = useMemo(() => {
    const out: string[] = [];
    const numeric = (f: FormField) => (f.type === "number" || f.type === "calculated") && f.id !== field.id;
    for (const s of schema.sections) {
      for (const f of s.fields) {
        if (numeric(f)) out.push(`{${f.key}}`);
        if (f.type === "group") for (const c of f.fields ?? []) if (c.type === "number" || c.type === "calculated") out.push(`sum({${f.key}.${c.key}})`);
      }
    }
    if (parent) for (const c of parent.fields ?? []) if (numeric(c)) out.push(`{${c.key}}`);
    return [...new Set(out)];
  }, [schema, field.id, parent]);

  return (
    <div className="space-y-2">
      <div>
        <Label htmlFor={id} className="text-xs" required>
          Formula
        </Label>
        <Textarea
          id={id}
          rows={2}
          className="min-h-0 font-mono text-xs"
          invalid={Boolean(error) && formula.length > 0}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-hint`}
          placeholder="{repair_cost} - {deductible}"
          value={formula}
          onChange={(e) => onChange(e.target.value)}
        />
        {error && formula.length > 0 && <p className="mt-1 text-xs text-danger">{error}</p>}
      </div>
      <div id={`${id}-hint`} className="rounded-md bg-surface-2 px-3 py-2 text-xs text-muted">
        <p>
          Reference fields as <code className="text-text">{"{field_key}"}</code>. Operators <code className="text-text">+ - * / ( )</code>.
        </p>
        <p className="mt-1">
          Functions: <code className="text-text">min</code>, <code className="text-text">max</code>, <code className="text-text">round(x, 2)</code>, <code className="text-text">abs</code>; group columns:{" "}
          <code className="text-text">{"sum({items.amount})"}</code>, <code className="text-text">count</code>, <code className="text-text">avg</code>.
        </p>
      </div>
      {refs.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-muted">Insert</p>
          <div className="flex flex-wrap gap-1">
            {refs.map((ref) => (
              <button key={ref} type="button" onClick={() => onChange(formula.trim() ? `${formula.trim()} + ${ref}` : ref)} className="rounded border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted hover:border-primary hover:text-primary">
                {ref}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
