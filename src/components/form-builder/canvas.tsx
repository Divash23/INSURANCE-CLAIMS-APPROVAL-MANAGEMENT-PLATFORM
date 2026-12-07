"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronDown, ChevronUp, Copy, GitBranch, GripVertical, Plus, Trash2 } from "lucide-react";
import type { FormField, FormSection } from "@shared/types";
import { Badge, Button, cn } from "@/components/ui";
import { FIELD_TYPE_META, type Selection } from "./model";

export const SECTION_DROP_PREFIX = "section:";

interface FieldCardProps {
  field: FormField;
  selected: boolean;
  hasIssue: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/** Visual body of a field card — reused by the DragOverlay. */
export function FieldCardBody({ field, hasIssue }: { field: FormField; hasIssue?: boolean }) {
  const meta = FIELD_TYPE_META[field.type];
  const Icon = meta.icon;
  return (
    <div className="flex min-w-0 flex-1 items-start gap-2.5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-2 text-muted">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-sm font-medium">{field.label || "Untitled field"}</span>
          {field.required && <span className="text-danger" aria-label="required">*</span>}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <code className="rounded bg-surface-2 px-1">{field.key}</code>
          <span>{meta.label}</span>
          {field.visibleWhen && <Badge tone="info">Conditional</Badge>}
          {field.requiredWhen && <Badge tone="warning">Required when…</Badge>}
          {field.isClaimAmount && <Badge tone="success">Claim amount</Badge>}
          {hasIssue && <Badge tone="danger">Issue</Badge>}
        </span>
        {field.type === "group" && (
          <span className="mt-1 block truncate text-xs text-muted">Columns: {(field.fields ?? []).map((c) => c.label).join(", ") || "none"}</span>
        )}
        {field.type === "calculated" && field.formula && <code className="mt-1 block truncate text-xs text-muted">= {field.formula}</code>}
      </span>
    </div>
  );
}

function SortableFieldCard({ field, selected, hasIssue, onSelect, onDuplicate, onDelete }: FieldCardProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: field.id, data: { source: "canvas" } });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group flex items-start gap-1 rounded-md border bg-surface p-2 transition-colors",
        selected ? "border-primary ring-2 ring-[var(--ring)]" : hasIssue ? "border-danger/50" : "border-border hover:border-muted/50",
        isDragging && "opacity-40",
      )}
    >
      <button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners} className="mt-1 cursor-grab touch-none rounded p-1 text-muted hover:bg-surface-2 active:cursor-grabbing" aria-label={`Reorder ${field.label}`}>
        <GripVertical className="h-4 w-4" />
      </button>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" aria-pressed={selected}>
        <FieldCardBody field={field} hasIssue={hasIssue} />
      </button>
      <div className="flex shrink-0 gap-0.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        <button type="button" onClick={onDuplicate} className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text" aria-label={`Duplicate ${field.label}`}>
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={onDelete} className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${field.label}`}>
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}

interface SectionCardProps {
  section: FormSection;
  index: number;
  total: number;
  selection: Selection;
  issueKeys: Set<string>;
  sectionHasIssue: boolean;
  onSelect: (s: Selection) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
  onDuplicateField: (id: string) => void;
  onDeleteField: (id: string) => void;
}

function SectionCard({ section, index, total, selection, issueKeys, sectionHasIssue, onSelect, onMove, onDelete, onDuplicateField, onDeleteField }: SectionCardProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `${SECTION_DROP_PREFIX}${section.id}`, data: { sectionId: section.id } });
  const selected = selection?.kind === "section" && selection.id === section.id;
  return (
    <section className={cn("rounded-lg border bg-surface-2/40", selected ? "border-primary" : sectionHasIssue ? "border-danger/50" : "border-border")} aria-label={`Section ${index + 1}: ${section.title}`}>
      <div className="flex flex-wrap items-start gap-2 border-b border-border px-3 py-2.5">
        <button type="button" onClick={() => onSelect({ kind: "section", id: section.id })} className="min-w-0 flex-1 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]" aria-pressed={selected}>
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Step {index + 1}</span>
            <span className="truncate text-sm font-semibold">{section.title || "Untitled section"}</span>
            {section.visibleWhen && (
              <Badge tone="violet">
                <GitBranch className="h-3 w-3" aria-hidden /> Branch
              </Badge>
            )}
          </span>
          {section.description && <span className="mt-0.5 block truncate text-xs text-muted">{section.description}</span>}
        </button>
        <div className="flex items-center gap-0.5">
          <button type="button" disabled={index === 0} onClick={() => onMove(-1)} className="rounded p-1.5 text-muted hover:bg-surface-2 disabled:opacity-30" aria-label="Move section up">
            <ChevronUp className="h-4 w-4" />
          </button>
          <button type="button" disabled={index === total - 1} onClick={() => onMove(1)} className="rounded p-1.5 text-muted hover:bg-surface-2 disabled:opacity-30" aria-label="Move section down">
            <ChevronDown className="h-4 w-4" />
          </button>
          <button type="button" onClick={onDelete} className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete section ${section.title}`}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div ref={setNodeRef} className={cn("p-2 transition-colors", isOver && "bg-primary-soft/60")}>
        <SortableContext id={section.id} items={section.fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1.5">
            {section.fields.map((field) => (
              <SortableFieldCard
                key={field.id}
                field={field}
                selected={selection?.kind === "field" && selection.id === field.id}
                hasIssue={issueKeys.has(field.key) || (field.fields ?? []).some((c) => issueKeys.has(c.key))}
                onSelect={() => onSelect({ kind: "field", id: field.id })}
                onDuplicate={() => onDuplicateField(field.id)}
                onDelete={() => onDeleteField(field.id)}
              />
            ))}
          </ul>
        </SortableContext>
        {section.fields.length === 0 && (
          <p className={cn("rounded-md border border-dashed px-3 py-6 text-center text-xs text-muted", isOver ? "border-primary" : "border-border")}>Drop a field here, or click a field type to add it.</p>
        )}
      </div>
    </section>
  );
}

export interface CanvasProps {
  sections: FormSection[];
  selection: Selection;
  issueKeys: Set<string>;
  issueSections: Set<number>;
  onSelect: (s: Selection) => void;
  onAddSection: () => void;
  onMoveSection: (index: number, dir: -1 | 1) => void;
  onDeleteSection: (id: string) => void;
  onDuplicateField: (id: string) => void;
  onDeleteField: (id: string) => void;
}

export function BuilderCanvas({ sections, selection, issueKeys, issueSections, onSelect, onAddSection, onMoveSection, onDeleteSection, onDuplicateField, onDeleteField }: CanvasProps) {
  return (
    <div className="space-y-3">
      {sections.map((section, i) => (
        <SectionCard
          key={section.id}
          section={section}
          index={i}
          total={sections.length}
          selection={selection}
          issueKeys={issueKeys}
          sectionHasIssue={issueSections.has(i)}
          onSelect={onSelect}
          onMove={(dir) => onMoveSection(i, dir)}
          onDelete={() => onDeleteSection(section.id)}
          onDuplicateField={onDuplicateField}
          onDeleteField={onDeleteField}
        />
      ))}
      <Button type="button" variant="secondary" className="w-full border-dashed" onClick={onAddSection}>
        <Plus className="h-4 w-4" /> Add section
      </Button>
    </div>
  );
}
