"use client";

import { INSURANCE_TYPES, type InsuranceType } from "@shared/types";
import { Label, Select, Textarea } from "@/components/ui";
import { titleCase } from "@/lib/format";
import { PanelSection, TextProp } from "./inputs";
import type { BuilderMeta } from "./model";

export function InsuranceTypeSelect({ id, value, onChange }: { id?: string; value: InsuranceType; onChange: (v: InsuranceType) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value as InsuranceType)}>
      {INSURANCE_TYPES.map((t) => (
        <option key={t} value={t}>
          {titleCase(t)}
        </option>
      ))}
    </Select>
  );
}

/** Form-level metadata, shown in the properties pane when nothing is selected. */
export function FormSettings({ meta, onChange }: { meta: BuilderMeta; onChange: (patch: Partial<BuilderMeta>) => void }) {
  return (
    <PanelSection title="Form settings">
      <TextProp label="Name" value={meta.name} onChange={(name) => onChange({ name })} error={meta.name.trim().length < 2 ? "Name needs at least 2 characters" : undefined} />
      <div>
        <Label htmlFor="form-description" className="text-xs">
          Description
        </Label>
        <Textarea id="form-description" rows={3} maxLength={500} className="min-h-0" value={meta.description} onChange={(e) => onChange({ description: e.target.value })} />
      </div>
      <div>
        <Label htmlFor="form-type" className="text-xs">
          Insurance type
        </Label>
        <InsuranceTypeSelect id="form-type" value={meta.insuranceType} onChange={(insuranceType) => onChange({ insuranceType })} />
      </div>
    </PanelSection>
  );
}
