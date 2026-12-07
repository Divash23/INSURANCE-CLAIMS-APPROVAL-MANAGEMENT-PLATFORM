"use client";

import { useId } from "react";
import type { FieldValidation, FormField } from "@shared/types";
import { Checkbox, Input, Label, Select } from "@/components/ui";
import { compact, NumberProp, TextProp } from "./inputs";

const FILE_TYPES = [
  { value: "application/pdf", label: "PDF" },
  { value: "image/jpeg", label: "JPG" },
  { value: "image/png", label: "PNG" },
  { value: "image/webp", label: "WEBP" },
];

function DateLimit({ label, value, onChange }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void }) {
  const id = useId();
  const mode = value === undefined ? "none" : value === "today" ? "today" : "date";
  return (
    <div>
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="flex gap-2">
        <Select id={id} className="w-28 shrink-0" value={mode} onChange={(e) => onChange(e.target.value === "none" ? undefined : e.target.value === "today" ? "today" : new Date().toISOString().slice(0, 10))}>
          <option value="none">None</option>
          <option value="today">Today</option>
          <option value="date">Date</option>
        </Select>
        {mode === "date" && <Input type="date" aria-label={`${label} date`} value={value ?? ""} onChange={(e) => onChange(e.target.value || undefined)} />}
      </div>
    </div>
  );
}

function patternError(pattern: string | undefined): string | undefined {
  if (!pattern) return undefined;
  try {
    new RegExp(pattern);
    return undefined;
  } catch {
    return "Not a valid regular expression";
  }
}

/** Type-specific validation settings. Values are stored on `field.validation`. */
export function ValidationEditor({ field, onChange }: { field: FormField; onChange: (validation: FieldValidation | undefined) => void }) {
  const v = field.validation ?? {};
  const set = (patch: Partial<FieldValidation>) => onChange(compact({ ...v, ...patch }));

  switch (field.type) {
    case "number":
    case "calculated":
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <NumberProp label="Minimum" value={v.min} onChange={(min) => set({ min })} />
            <NumberProp label="Maximum" value={v.max} onChange={(max) => set({ max })} />
          </div>
          <Checkbox label="Whole numbers only" checked={Boolean(v.integer)} onChange={(integer) => set({ integer: integer || undefined })} />
        </div>
      );
    case "text":
    case "textarea":
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <NumberProp label="Min length" min={0} step={1} value={v.minLength} onChange={(minLength) => set({ minLength })} />
            <NumberProp label="Max length" min={1} step={1} value={v.maxLength} onChange={(maxLength) => set({ maxLength })} />
          </div>
          <TextProp label="Pattern (regex)" mono placeholder="e.g. [A-Z]{2}[0-9]{2}[A-Z]{1,2}[0-9]{4}" value={v.pattern} onChange={(pattern) => set({ pattern })} error={patternError(v.pattern)} hint="The whole answer must match." />
          {v.pattern && <TextProp label="Pattern error message" placeholder="Enter a valid registration number" value={v.patternMessage} onChange={(patternMessage) => set({ patternMessage })} />}
        </div>
      );
    case "date":
      return (
        <div className="space-y-3">
          <DateLimit label="Earliest date" value={v.minDate} onChange={(minDate) => set({ minDate })} />
          <DateLimit label="Latest date" value={v.maxDate} onChange={(maxDate) => set({ maxDate })} />
        </div>
      );
    case "checkbox":
      if (!field.options?.length) return <p className="text-xs text-muted">Mark the field required to make customers tick it.</p>;
      return (
        <div className="grid grid-cols-2 gap-2">
          <NumberProp label="Min selected" min={0} step={1} value={v.minSelected} onChange={(minSelected) => set({ minSelected })} />
          <NumberProp label="Max selected" min={1} step={1} value={v.maxSelected} onChange={(maxSelected) => set({ maxSelected })} />
        </div>
      );
    case "file": {
      const allowed = v.allowedFileTypes ?? [];
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <NumberProp label="Max files" min={1} step={1} value={v.maxFiles} onChange={(maxFiles) => set({ maxFiles })} />
            <NumberProp label="Max size (MB)" min={0.1} value={v.maxFileSizeMB} onChange={(maxFileSizeMB) => set({ maxFileSizeMB })} />
          </div>
          <fieldset>
            <legend className="mb-1 text-xs font-medium">Allowed types</legend>
            <div className="flex flex-wrap gap-3">
              {FILE_TYPES.map((t) => (
                <Checkbox
                  key={t.value}
                  label={t.label}
                  checked={allowed.includes(t.value)}
                  onChange={(on) => set({ allowedFileTypes: on ? [...allowed, t.value] : allowed.filter((a) => a !== t.value) })}
                />
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">{allowed.length ? "Only the checked types are accepted." : "None checked: PDF, JPG, PNG and WEBP are accepted."}</p>
          </fieldset>
        </div>
      );
    }
    default:
      return <p className="text-xs text-muted">No extra validation for this field type.</p>;
  }
}
