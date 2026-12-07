"use client";

import { useMemo } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import type { FieldType, FormField, FormSchema } from "@shared/types";
import { ConditionEditor } from "@/components/condition-editor";
import { Button, Checkbox, Textarea, Label } from "@/components/ui";
import { FormulaEditor } from "./formula-editor";
import { GroupChildren } from "./group-children";
import { NumberProp, PanelSection, TextProp, Toggle } from "./inputs";
import { allKeys, conditionFieldsFor, FIELD_TYPE_META, type FieldLocation, snakeCase, uniqueKey } from "./model";
import { OptionsEditor } from "./options-editor";
import { ValidationEditor } from "./validation-editor";

const KEY_RE = /^[a-z][a-z0-9_]*$/;
const HAS_PLACEHOLDER: FieldType[] = ["text", "textarea", "number", "select"];

interface Props {
  schema: FormSchema;
  location: FieldLocation;
  /** True while the key still follows the label (new fields only — published keys never move silently). */
  autoKey: boolean;
  onUpdate: (fn: (f: FormField) => FormField) => void;
  onKeyEdited: () => void;
  onDelete: () => void;
  onSelectField: (id: string) => void;
  onAddChild: (type: FieldType) => void;
}

export function FieldProperties({ schema, location, autoKey, onUpdate, onKeyEdited, onDelete, onSelectField, onAddChild }: Props) {
  const { field, parent } = location;
  const meta = FIELD_TYPE_META[field.type];
  const Icon = meta.icon;
  const conditionFields = useMemo(() => conditionFieldsFor(schema, field.id), [schema, field.id]);
  const otherKeys = useMemo(() => {
    const keys = allKeys(schema);
    keys.delete(field.key);
    return keys;
  }, [schema, field.key]);

  const set = (patch: Partial<FormField>) => onUpdate((f) => ({ ...f, ...patch }));
  const keyError = !KEY_RE.test(field.key) ? "Use snake_case: start with a letter, then a–z, 0–9 or _" : otherKeys.has(field.key) ? "Another field already uses this key" : undefined;
  const hasOptions = field.type === "select" || field.type === "radio" || field.type === "checkbox";

  return (
    <div>
      <div className="flex items-start gap-2 border-b border-border px-4 py-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          {parent && (
            <button type="button" onClick={() => onSelectField(parent.id)} className="mb-0.5 inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <ArrowLeft className="h-3 w-3" /> {parent.label}
            </button>
          )}
          <h2 className="truncate text-sm font-semibold">{field.label || "Untitled field"}</h2>
          <p className="text-xs text-muted">{meta.label}</p>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onDelete} aria-label="Delete field" className="text-danger hover:text-danger">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <PanelSection title="Basics">
        <TextProp
          label="Label"
          value={field.label}
          onChange={(label) => onUpdate((f) => ({ ...f, label, ...(autoKey ? { key: uniqueKey(snakeCase(label), otherKeys) } : {}) }))}
          error={field.label.trim() ? undefined : "Label is required"}
        />
        <TextProp
          label="Key"
          mono
          value={field.key}
          onChange={(key) => {
            onKeyEdited();
            set({ key: key.toLowerCase().replace(/[\s-]+/g, "_") });
          }}
          error={keyError}
          hint={autoKey ? "Generated from the label. Used in claim data, conditions and formulas." : "Used in claim data, conditions and formulas — renaming breaks references."}
        />
        <div>
          <Label htmlFor={`help-${field.id}`} className="text-xs">
            Help text
          </Label>
          <Textarea id={`help-${field.id}`} rows={2} className="min-h-0" value={field.helpText ?? ""} onChange={(e) => set({ helpText: e.target.value || undefined })} />
        </div>
        {HAS_PLACEHOLDER.includes(field.type) && <TextProp label="Placeholder" value={field.placeholder} onChange={(placeholder) => set({ placeholder: placeholder || undefined })} />}
      </PanelSection>

      {field.type !== "calculated" && (
        <PanelSection title="Required">
          <Toggle label="Always required" checked={Boolean(field.required)} onChange={(required) => set({ required: required || undefined, ...(required ? { requiredWhen: undefined } : {}) })} />
          {!field.required && (
            <div>
              <p className="mb-1.5 text-xs font-medium">Required only when…</p>
              <ConditionEditor value={field.requiredWhen} onChange={(requiredWhen) => set({ requiredWhen })} fields={conditionFields} emptyLabel="Optional" />
            </div>
          )}
        </PanelSection>
      )}

      <PanelSection title="Visibility" description="Hidden fields are not shown, validated or stored.">
        <ConditionEditor value={field.visibleWhen} onChange={(visibleWhen) => set({ visibleWhen })} fields={conditionFields} emptyLabel="Always visible" />
      </PanelSection>

      {hasOptions && (
        <PanelSection title="Options" description={field.type === "checkbox" ? "Leave empty for a single yes/no checkbox; add options for a multi-select." : undefined}>
          <OptionsEditor options={field.options ?? []} onChange={(options) => set({ options })} />
        </PanelSection>
      )}

      {field.type === "calculated" && (
        <PanelSection title="Formula">
          <FormulaEditor schema={schema} field={field} parent={parent} onChange={(formula) => set({ formula })} />
        </PanelSection>
      )}

      {field.type === "group" && (
        <PanelSection title="Repeatable items">
          <div className="grid grid-cols-2 gap-2">
            <NumberProp label="Min items" min={0} step={1} value={field.minItems} onChange={(minItems) => set({ minItems })} />
            <NumberProp label="Max items" min={1} step={1} value={field.maxItems} onChange={(maxItems) => set({ maxItems })} />
          </div>
          <GroupChildren group={field} onChange={(fields) => set({ fields })} onAdd={onAddChild} onSelect={onSelectField} />
        </PanelSection>
      )}

      {field.type !== "group" && (
        <PanelSection title="Validation">
          <ValidationEditor field={field} onChange={(validation) => set({ validation })} />
        </PanelSection>
      )}

      {(field.type === "number" || field.type === "calculated") && !parent && (
        <PanelSection title="Claim amount">
          <Checkbox label="This field is the amount being claimed" checked={Boolean(field.isClaimAmount)} onChange={(isClaimAmount) => set({ isClaimAmount: isClaimAmount || undefined })} />
          <p className="text-xs text-muted">Used for coverage checks, workflow routing and reports. Mark exactly one field per form.</p>
        </PanelSection>
      )}
    </div>
  );
}
