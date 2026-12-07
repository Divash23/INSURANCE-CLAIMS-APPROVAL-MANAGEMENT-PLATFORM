import {
  Calculator,
  Calendar,
  CheckSquare,
  ChevronDownSquare,
  CircleDot,
  Hash,
  Layers,
  type LucideIcon,
  Paperclip,
  Text,
  Type,
} from "lucide-react";
import type { FieldType, FormField, FormSchema, FormSection, InsuranceType } from "@shared/types";
import type { ConditionFieldOption } from "@/components/condition-editor";

/** Shapes returned by the forms API. */
export interface FormRecord {
  _id: string;
  name: string;
  description: string;
  insuranceType: InsuranceType;
  draftSchema: FormSchema;
  hasUnpublishedChanges: boolean;
  latestVersion: number;
  isTemplate: boolean;
  updatedAt: string;
}

export interface FormListRow extends Omit<FormRecord, "draftSchema"> {
  products: string[];
}

export interface FormVersionRow {
  _id: string;
  version: number;
  publishedAt: string;
  publishedBy?: { _id: string; name: string } | null;
  changelog: string;
  claimCount: number;
}

export interface BuilderMeta {
  name: string;
  description: string;
  insuranceType: InsuranceType;
}

export type Selection = { kind: "field"; id: string } | { kind: "section"; id: string } | null;

export const FIELD_TYPE_META: Record<FieldType, { label: string; icon: LucideIcon; hint: string }> = {
  text: { label: "Short text", icon: Type, hint: "Single line answer" },
  textarea: { label: "Long text", icon: Text, hint: "Multi-line description" },
  number: { label: "Number", icon: Hash, hint: "Amounts, counts" },
  date: { label: "Date", icon: Calendar, hint: "Calendar date" },
  select: { label: "Dropdown", icon: ChevronDownSquare, hint: "Pick one from a list" },
  radio: { label: "Radio", icon: CircleDot, hint: "Pick one, all visible" },
  checkbox: { label: "Checkbox", icon: CheckSquare, hint: "Yes/no or multi-select" },
  file: { label: "File upload", icon: Paperclip, hint: "Photos, PDFs" },
  group: { label: "Repeatable group", icon: Layers, hint: "List of items" },
  calculated: { label: "Calculated", icon: Calculator, hint: "Formula from other fields" },
};

export function snakeCase(label: string): string {
  const key = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  if (!key) return "field";
  return /^[a-z]/.test(key) ? key : `f_${key}`;
}

export function allKeys(schema: FormSchema): Set<string> {
  const keys = new Set<string>();
  for (const s of schema.sections) {
    for (const f of s.fields) {
      keys.add(f.key);
      f.fields?.forEach((c) => keys.add(c.key));
    }
  }
  return keys;
}

export function uniqueKey(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

export function newField(type: FieldType, taken: Set<string>): FormField {
  const label = type === "group" ? "Items" : `New ${FIELD_TYPE_META[type].label.toLowerCase()}`;
  const field: FormField = { id: crypto.randomUUID(), key: uniqueKey(snakeCase(label), taken), label, type };
  if (type === "select" || type === "radio") {
    field.options = [
      { label: "Option 1", value: "option_1" },
      { label: "Option 2", value: "option_2" },
    ];
  }
  if (type === "calculated") field.formula = "";
  if (type === "group") {
    const childKey = uniqueKey("description", new Set([...taken, field.key]));
    field.fields = [{ id: crypto.randomUUID(), key: childKey, label: "Description", type: "text" }];
  }
  return field;
}

export function newSection(index: number): FormSection {
  return { id: crypto.randomUUID(), title: `Section ${index + 1}`, fields: [] };
}

export interface FieldLocation {
  field: FormField;
  sectionIndex: number;
  fieldIndex: number;
  /** Set when the field is a child of a repeatable group. */
  parent?: FormField;
}

export function findField(schema: FormSchema, id: string): FieldLocation | null {
  for (let si = 0; si < schema.sections.length; si++) {
    const fields = schema.sections[si].fields;
    for (let fi = 0; fi < fields.length; fi++) {
      if (fields[fi].id === id) return { field: fields[fi], sectionIndex: si, fieldIndex: fi };
      const child = fields[fi].fields?.findIndex((c) => c.id === id) ?? -1;
      if (child >= 0) return { field: fields[fi].fields![child], sectionIndex: si, fieldIndex: child, parent: fields[fi] };
    }
  }
  return null;
}

/** Immutable update of one field (top-level or group child) by id. */
export function mapField(schema: FormSchema, id: string, fn: (f: FormField) => FormField): FormSchema {
  const visit = (fields: FormField[]): FormField[] =>
    fields.map((f) => (f.id === id ? fn(f) : f.fields ? { ...f, fields: visit(f.fields) } : f));
  return { sections: schema.sections.map((s) => ({ ...s, fields: visit(s.fields) })) };
}

export function removeField(schema: FormSchema, id: string): FormSchema {
  const visit = (fields: FormField[]): FormField[] => fields.filter((f) => f.id !== id).map((f) => (f.fields ? { ...f, fields: visit(f.fields) } : f));
  return { sections: schema.sections.map((s) => ({ ...s, fields: visit(s.fields) })) };
}

export function conditionKind(field: FormField): ConditionFieldOption["kind"] {
  if (field.type === "number" || field.type === "calculated") return "number";
  if (field.type === "date") return "date";
  if (field.type === "checkbox" && !field.options?.length) return "boolean";
  if (field.options?.length) return "choice";
  return "text";
}

function toOption(field: FormField, prefix = ""): ConditionFieldOption {
  return { value: field.key, label: `${prefix}${field.label} (${field.key})`, kind: conditionKind(field), options: field.options };
}

const CONDITIONABLE = (f: FormField) => f.type !== "group" && f.type !== "file";

/**
 * Fields a given field may reference in visibleWhen / requiredWhen: every top-level field except itself,
 * plus siblings when the field lives inside a repeatable group (engine forbids cross-group refs).
 */
export function conditionFieldsFor(schema: FormSchema, fieldId: string): ConditionFieldOption[] {
  const loc = findField(schema, fieldId);
  const out: ConditionFieldOption[] = [];
  for (const s of schema.sections) for (const f of s.fields) if (f.id !== fieldId && CONDITIONABLE(f)) out.push(toOption(f));
  if (loc?.parent) for (const c of loc.parent.fields ?? []) if (c.id !== fieldId && CONDITIONABLE(c)) out.push(toOption(c, `${loc.parent.label} › `));
  return out;
}

/** Sections may only branch on answers from earlier sections. */
export function conditionFieldsForSection(schema: FormSchema, sectionId: string): ConditionFieldOption[] {
  const index = schema.sections.findIndex((s) => s.id === sectionId);
  return schema.sections
    .slice(0, Math.max(0, index))
    .flatMap((s) => s.fields)
    .filter(CONDITIONABLE)
    .map((f) => toOption(f));
}

export function countFields(schema: FormSchema): number {
  return schema.sections.reduce((n, s) => n + s.fields.length, 0);
}

/** Deep copy with fresh ids and unique keys (`taken` is updated in place). */
export function cloneField(field: FormField, taken: Set<string>): FormField {
  const fresh = (f: FormField, labelSuffix: string): FormField => {
    const key = uniqueKey(`${f.key}_copy`.slice(0, 64), taken);
    taken.add(key);
    return { ...structuredClone(f), id: crypto.randomUUID(), key, label: `${f.label}${labelSuffix}`, isClaimAmount: undefined };
  };
  const copy = fresh(field, " (copy)");
  if (field.fields) copy.fields = field.fields.map((c) => fresh(c, ""));
  return copy;
}
