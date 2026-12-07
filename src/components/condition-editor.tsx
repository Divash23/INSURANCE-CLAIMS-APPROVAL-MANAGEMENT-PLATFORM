"use client";

import { Plus, Trash2 } from "lucide-react";
import { isConditionGroup } from "@shared/conditions";
import type { Condition, ConditionGroup, FieldOption, Operator, Primitive } from "@shared/types";
import { Button, cn, Input, Select } from "./ui";

/**
 * Visual editor for the declarative condition JSON used everywhere:
 * form visibility/required rules, section branching, workflow routing, rejection rules,
 * product eligibility and business rules. Admins never write code.
 */

export interface ConditionFieldOption {
  /** Field key or context path, e.g. `incident_type`, `amount`, `data.incident_type`, `flags.requiresSeniorApproval`. */
  value: string;
  label: string;
  kind?: "text" | "number" | "date" | "boolean" | "choice";
  options?: FieldOption[];
}

const OPERATOR_LABELS: Record<Operator, string> = {
  eq: "equals",
  neq: "does not equal",
  gt: "greater than",
  gte: "at least",
  lt: "less than",
  lte: "at most",
  in: "is one of",
  not_in: "is not one of",
  contains: "contains",
  is_empty: "is empty",
  is_not_empty: "is not empty",
  is_true: "is true / yes",
  is_false: "is false / no",
};

const OPERATORS_BY_KIND: Record<string, Operator[]> = {
  text: ["eq", "neq", "contains", "in", "not_in", "is_empty", "is_not_empty"],
  number: ["eq", "neq", "gt", "gte", "lt", "lte", "is_empty", "is_not_empty"],
  date: ["eq", "gt", "gte", "lt", "lte", "is_empty", "is_not_empty"],
  boolean: ["is_true", "is_false"],
  choice: ["eq", "neq", "in", "not_in", "contains", "is_empty", "is_not_empty"],
};

const NO_VALUE: Operator[] = ["is_empty", "is_not_empty", "is_true", "is_false"];

export function emptyGroup(): ConditionGroup {
  return { combinator: "and", conditions: [] };
}

function ValueInput({ condition, field, onChange }: { condition: Condition; field?: ConditionFieldOption; onChange: (v: Primitive | Primitive[] | undefined) => void }) {
  if (NO_VALUE.includes(condition.operator)) return null;
  const multi = condition.operator === "in" || condition.operator === "not_in";
  const kind = field?.kind ?? "text";

  if (field?.options?.length && !multi) {
    return (
      <Select className="min-w-32 flex-1" value={String(condition.value ?? "")} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select…</option>
        {field.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    );
  }
  if (field?.options?.length && multi) {
    const selected = Array.isArray(condition.value) ? condition.value.map(String) : [];
    return (
      <div className="flex min-w-32 flex-1 flex-wrap gap-1">
        {field.options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <button
              type="button"
              key={o.value}
              onClick={() => onChange(on ? selected.filter((s) => s !== o.value) : [...selected, o.value])}
              className={cn("rounded-full border px-2 py-0.5 text-xs", on ? "border-primary bg-primary-soft text-primary" : "border-border text-muted")}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    );
  }
  if (multi) {
    return (
      <Input
        className="min-w-32 flex-1"
        placeholder="comma, separated, values"
        value={Array.isArray(condition.value) ? condition.value.join(", ") : String(condition.value ?? "")}
        onChange={(e) => onChange(e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
      />
    );
  }
  return (
    <Input
      className="min-w-32 flex-1"
      type={kind === "number" ? "number" : kind === "date" ? "date" : "text"}
      value={condition.value === undefined ? "" : String(condition.value)}
      onChange={(e) => onChange(kind === "number" ? (e.target.value === "" ? undefined : Number(e.target.value)) : e.target.value)}
    />
  );
}

function ConditionRow({ condition, fields, onChange, onRemove }: { condition: Condition; fields: ConditionFieldOption[]; onChange: (c: Condition) => void; onRemove: () => void }) {
  const field = fields.find((f) => f.value === condition.field);
  const operators = OPERATORS_BY_KIND[field?.kind ?? "text"] ?? OPERATORS_BY_KIND.text;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        className="w-auto min-w-40 flex-1"
        value={condition.field}
        onChange={(e) => {
          const next = fields.find((f) => f.value === e.target.value);
          const ops = OPERATORS_BY_KIND[next?.kind ?? "text"];
          onChange({ field: e.target.value, operator: ops.includes(condition.operator) ? condition.operator : ops[0], value: undefined });
        }}
      >
        <option value="">Choose field…</option>
        {fields.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
        {condition.field && !field && <option value={condition.field}>{condition.field} (unknown)</option>}
      </Select>
      <Select className="w-auto min-w-32" value={condition.operator} onChange={(e) => onChange({ ...condition, operator: e.target.value as Operator, value: NO_VALUE.includes(e.target.value as Operator) ? undefined : condition.value })}>
        {operators.map((op) => (
          <option key={op} value={op}>
            {OPERATOR_LABELS[op]}
          </option>
        ))}
      </Select>
      <ValueInput condition={condition} field={field} onChange={(value) => onChange({ ...condition, value })} />
      <button type="button" onClick={onRemove} className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label="Remove condition">
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

function GroupEditor({ group, fields, onChange, depth, onRemove }: { group: ConditionGroup; fields: ConditionFieldOption[]; onChange: (g: ConditionGroup) => void; depth: number; onRemove?: () => void }) {
  const update = (index: number, node: Condition | ConditionGroup) => onChange({ ...group, conditions: group.conditions.map((c, i) => (i === index ? node : c)) });
  const remove = (index: number) => onChange({ ...group, conditions: group.conditions.filter((_, i) => i !== index) });

  return (
    <div className={cn("space-y-2", depth > 0 && "rounded-md border border-dashed border-border p-3")}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>Match</span>
        <Select className="h-7 w-auto py-0 text-xs" value={group.combinator} onChange={(e) => onChange({ ...group, combinator: e.target.value as "and" | "or" })}>
          <option value="and">ALL of</option>
          <option value="or">ANY of</option>
        </Select>
        <span>the following</span>
        {onRemove && (
          <button type="button" onClick={onRemove} className="ml-auto text-danger hover:underline">
            Remove group
          </button>
        )}
      </div>
      {group.conditions.map((node, i) =>
        isConditionGroup(node) ? (
          <GroupEditor key={i} group={node} fields={fields} depth={depth + 1} onChange={(g) => update(i, g)} onRemove={() => remove(i)} />
        ) : (
          <ConditionRow key={i} condition={node} fields={fields} onChange={(c) => update(i, c)} onRemove={() => remove(i)} />
        ),
      )}
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => onChange({ ...group, conditions: [...group.conditions, { field: fields[0]?.value ?? "", operator: "eq" }] })}>
          <Plus className="h-3.5 w-3.5" /> Condition
        </Button>
        {depth < 2 && (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...group, conditions: [...group.conditions, { combinator: group.combinator === "and" ? "or" : "and", conditions: [] }] })}>
            <Plus className="h-3.5 w-3.5" /> Nested group
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * `value === undefined` means "no condition" (always true). Removing the last condition clears it.
 */
export function ConditionEditor({
  value,
  onChange,
  fields,
  emptyLabel = "No conditions — always applies",
}: {
  value: ConditionGroup | undefined | null;
  onChange: (value: ConditionGroup | undefined) => void;
  fields: ConditionFieldOption[];
  emptyLabel?: string;
}) {
  if (!value || value.conditions.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-border px-3 py-2">
        <span className="text-xs text-muted">{emptyLabel}</span>
        <Button type="button" size="sm" variant="secondary" disabled={!fields.length} onClick={() => onChange({ combinator: "and", conditions: [{ field: fields[0]?.value ?? "", operator: "eq" }] })}>
          <Plus className="h-3.5 w-3.5" /> Add condition
        </Button>
      </div>
    );
  }
  return <GroupEditor group={value} fields={fields} depth={0} onChange={(g) => onChange(g.conditions.length ? g : undefined)} />;
}

/** Standard context paths available to workflow routing & business rules. */
export function contextFields(formFields: ConditionFieldOption[] = []): ConditionFieldOption[] {
  return [
    { value: "amount", label: "Claim amount", kind: "number" },
    {
      value: "insuranceType",
      label: "Insurance type",
      kind: "choice",
      options: ["vehicle", "property", "travel", "health", "life", "other"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
    },
    { value: "productCode", label: "Product code", kind: "text" },
    { value: "priority", label: "Priority", kind: "choice", options: ["low", "normal", "high", "urgent"].map((v) => ({ value: v, label: v })) },
    { value: "flags.requiresSeniorApproval", label: "Flag: requires senior approval", kind: "boolean" },
    ...formFields.map((f) => ({ ...f, value: f.value.startsWith("data.") ? f.value : `data.${f.value}`, label: `Answer: ${f.label}` })),
  ];
}
