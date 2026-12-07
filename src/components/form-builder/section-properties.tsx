"use client";

import { useMemo } from "react";
import { GitBranch, Trash2 } from "lucide-react";
import type { FormSchema, FormSection } from "@shared/types";
import { ConditionEditor } from "@/components/condition-editor";
import { Button, Label, Textarea } from "@/components/ui";
import { PanelSection, TextProp } from "./inputs";
import { conditionFieldsForSection } from "./model";

export function SectionProperties({ schema, section, index, onChange, onDelete }: { schema: FormSchema; section: FormSection; index: number; onChange: (patch: Partial<FormSection>) => void; onDelete: () => void }) {
  const fields = useMemo(() => conditionFieldsForSection(schema, section.id), [schema, section.id]);
  return (
    <div>
      <div className="flex items-start gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">Step {index + 1}</p>
          <h2 className="truncate text-sm font-semibold">{section.title || "Untitled section"}</h2>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onDelete} aria-label="Delete section" className="text-danger hover:text-danger">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      <PanelSection title="Section">
        <TextProp label="Title" value={section.title} onChange={(title) => onChange({ title })} error={section.title.trim() ? undefined : "Title is required"} />
        <div>
          <Label htmlFor={`sd-${section.id}`} className="text-xs">
            Description
          </Label>
          <Textarea id={`sd-${section.id}`} rows={2} className="min-h-0" value={section.description ?? ""} onChange={(e) => onChange({ description: e.target.value || undefined })} />
        </div>
      </PanelSection>
      <PanelSection title="Branching" description="Show this step only when earlier answers match. Skipped steps are not validated or stored.">
        {index === 0 && !section.visibleWhen ? (
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <GitBranch className="h-3.5 w-3.5" aria-hidden /> The first step is always shown.
          </p>
        ) : (
          <ConditionEditor value={section.visibleWhen} onChange={(visibleWhen) => onChange({ visibleWhen })} fields={fields} emptyLabel="Always shown" />
        )}
      </PanelSection>
    </div>
  );
}
