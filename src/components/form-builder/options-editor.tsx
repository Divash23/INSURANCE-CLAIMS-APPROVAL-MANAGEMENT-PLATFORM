"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import type { FieldOption } from "@shared/types";
import { Button, Input } from "@/components/ui";
import { snakeCase, uniqueKey } from "./model";

/** Choice list editor. The stored value follows the label until the admin edits it by hand. */
export function OptionsEditor({ options, onChange }: { options: FieldOption[]; onChange: (options: FieldOption[] | undefined) => void }) {
  const update = (i: number, patch: Partial<FieldOption>) => onChange(options.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...options];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    onChange(next);
  };
  const values = options.map((o) => o.value);
  const duplicates = new Set(values.filter((v, i) => values.indexOf(v) !== i));

  return (
    <div className="space-y-2">
      {options.length > 0 && (
        <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5 text-xs font-medium text-muted" aria-hidden>
          <span>Label</span>
          <span>Stored value</span>
          <span className="w-[4.5rem]" />
        </div>
      )}
      {options.map((o, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-1.5">
          <Input
            aria-label={`Option ${i + 1} label`}
            value={o.label}
            onChange={(e) => {
              const label = e.target.value;
              const follows = o.value === snakeCase(o.label) || !o.value;
              update(i, follows ? { label, value: uniqueKey(snakeCase(label), new Set(values.filter((_, j) => j !== i))) } : { label });
            }}
          />
          <Input aria-label={`Option ${i + 1} value`} className="font-mono text-xs" invalid={duplicates.has(o.value) || !o.value} value={o.value} onChange={(e) => update(i, { value: e.target.value })} />
          <div className="flex">
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-muted hover:bg-surface-2 disabled:opacity-30" aria-label={`Move option ${i + 1} up`}>
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button type="button" disabled={i === options.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-muted hover:bg-surface-2 disabled:opacity-30" aria-label={`Move option ${i + 1} down`}>
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => onChange(options.length > 1 ? options.filter((_, j) => j !== i) : undefined)} className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Remove option ${i + 1}`}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
      {duplicates.size > 0 && <p className="text-xs text-danger">Option values must be unique.</p>}
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => {
          const label = `Option ${options.length + 1}`;
          onChange([...options, { label, value: uniqueKey(snakeCase(label), new Set(values)) }]);
        }}
      >
        <Plus className="h-3.5 w-3.5" /> Add option
      </Button>
    </div>
  );
}
