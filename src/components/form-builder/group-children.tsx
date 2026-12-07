"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Plus, Trash2 } from "lucide-react";
import { FIELD_TYPES, type FieldType, type FormField } from "@shared/types";
import { Button, Select } from "@/components/ui";
import { FIELD_TYPE_META } from "./model";

const CHILD_TYPES = FIELD_TYPES.filter((t) => t !== "group");

/** Columns of a repeatable group. Clicking a column opens its own properties. */
export function GroupChildren({ group, onChange, onAdd, onSelect }: { group: FormField; onChange: (fields: FormField[]) => void; onAdd: (type: FieldType) => void; onSelect: (id: string) => void }) {
  const [type, setType] = useState<FieldType>("text");
  const children = group.fields ?? [];
  const move = (i: number, dir: -1 | 1) => {
    const next = [...children];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      {children.length === 0 && <p className="text-xs text-danger">A group needs at least one column.</p>}
      <ul className="divide-y divide-border rounded-md border border-border">
        {children.map((child, i) => {
          const Icon = FIELD_TYPE_META[child.type].icon;
          return (
            <li key={child.id} className="flex items-center gap-1 px-2 py-1.5">
              <button type="button" onClick={() => onSelect(child.id)} className="flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-surface-2">
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                <span className="min-w-0 flex-1 truncate">
                  {child.label}
                  {child.required && <span className="text-danger"> *</span>}
                  <code className="ml-1.5 text-xs text-muted">{child.key}</code>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted" aria-hidden />
              </button>
              <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-muted hover:bg-surface-2 disabled:opacity-30" aria-label={`Move ${child.label} up`}>
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button type="button" disabled={i === children.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-muted hover:bg-surface-2 disabled:opacity-30" aria-label={`Move ${child.label} down`}>
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => onChange(children.filter((c) => c.id !== child.id))} className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${child.label}`}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex gap-2">
        <Select aria-label="Column type" value={type} onChange={(e) => setType(e.target.value as FieldType)}>
          {CHILD_TYPES.map((t) => (
            <option key={t} value={t}>
              {FIELD_TYPE_META[t].label}
            </option>
          ))}
        </Select>
        <Button type="button" size="sm" variant="secondary" className="h-9 shrink-0" onClick={() => onAdd(type)}>
          <Plus className="h-3.5 w-3.5" /> Add column
        </Button>
      </div>
    </div>
  );
}
