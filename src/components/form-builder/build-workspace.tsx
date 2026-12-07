"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  closestCenter,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { MousePointerClick } from "lucide-react";
import type { SchemaIssue } from "@shared/form-engine";
import type { FieldType, FormField, FormSchema, FormSection } from "@shared/types";
import { BuilderCanvas, FieldCardBody, SECTION_DROP_PREFIX } from "./canvas";
import { FieldProperties } from "./field-properties";
import { FormSettings } from "./form-settings";
import { IssuesPanel, issueTargets } from "./issues-panel";
import { allKeys, type BuilderMeta, cloneField, FIELD_TYPE_META, findField, mapField, newField, newSection, removeField, type Selection } from "./model";
import { FieldPalette, PALETTE_PREFIX } from "./palette";
import { SectionProperties } from "./section-properties";

type Updater = (fn: (schema: FormSchema) => FormSchema) => void;

interface Props {
  draft: FormSchema;
  update: Updater;
  meta: BuilderMeta;
  onMetaChange: (patch: Partial<BuilderMeta>) => void;
  issues: SchemaIssue[];
  selection: Selection;
  onSelect: (s: Selection) => void;
  autoKeyIds: Set<string>;
  setAutoKey: (id: string, auto: boolean) => void;
}

/** Prefer field cards under the pointer; fall back to the section drop zone, then to the nearest item (keyboard). */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  if (!hits.length) return closestCenter(args);
  const fieldHit = hits.find((h) => !String(h.id).startsWith(SECTION_DROP_PREFIX));
  return fieldHit ? [fieldHit] : hits;
};

function insertAt<T>(list: T[], index: number, item: T): T[] {
  const next = [...list];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
  return next;
}

export function BuildWorkspace({ draft, update, meta, onMetaChange, issues, selection, onSelect, autoKeyIds, setAutoKey }: Props) {
  const [dragging, setDragging] = useState<{ type: "palette"; fieldType: FieldType } | { type: "field"; field: FormField } | null>(null);
  const propertiesRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const targets = useMemo(() => issueTargets(draft, issues), [draft, issues]);

  // On narrow screens the properties pane sits below the canvas — bring it into view on selection.
  useEffect(() => {
    if (selection && window.matchMedia("(max-width: 1023px)").matches) propertiesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selection]);

  const location = selection?.kind === "field" ? findField(draft, selection.id) : null;
  const sectionIndex = selection?.kind === "section" ? draft.sections.findIndex((s) => s.id === selection.id) : -1;

  // ---------- operations ----------
  const addField = (type: FieldType, target?: { sectionIndex: number; index: number }) => {
    const field = newField(type, allKeys(draft));
    update((schema) => {
      const sections = schema.sections.length ? schema.sections : [newSection(0)];
      let si = target?.sectionIndex ?? sections.length - 1;
      let index = target?.index ?? Infinity;
      if (!target && selection) {
        if (selection.kind === "section") si = Math.max(0, sections.findIndex((s) => s.id === selection.id));
        const loc = selection.kind === "field" ? findField(schema, selection.id) : null;
        if (loc) {
          si = loc.sectionIndex;
          index = (loc.parent ? sections[si].fields.findIndex((f) => f.id === loc.parent!.id) : loc.fieldIndex) + 1;
        }
      }
      return { sections: sections.map((s, i) => (i === si ? { ...s, fields: insertAt(s.fields, index, field) } : s)) };
    });
    setAutoKey(field.id, true);
    onSelect({ kind: "field", id: field.id });
  };

  const updateField = (id: string, fn: (f: FormField) => FormField) =>
    update((schema) => {
      let next = mapField(schema, id, fn);
      const updated = findField(next, id)?.field;
      // Only one field can carry the claim amount.
      if (updated?.isClaimAmount && !findField(schema, id)?.field.isClaimAmount) {
        next = { sections: next.sections.map((s) => ({ ...s, fields: s.fields.map((f) => (f.id !== id && f.isClaimAmount ? { ...f, isClaimAmount: undefined } : f)) })) };
      }
      return next;
    });

  const deleteField = (id: string) => {
    const loc = findField(draft, id);
    if (loc?.field.type === "group" && (loc.field.fields?.length ?? 0) > 0 && !window.confirm(`Delete "${loc.field.label}" and its ${loc.field.fields?.length} column(s)?`)) return;
    update((schema) => removeField(schema, id));
    onSelect(loc?.parent ? { kind: "field", id: loc.parent.id } : null);
  };

  const duplicateField = (id: string) => {
    const loc = findField(draft, id);
    if (!loc || loc.parent) return;
    const copy = cloneField(loc.field, allKeys(draft));
    update((schema) => ({ sections: schema.sections.map((s, i) => (i === loc.sectionIndex ? { ...s, fields: insertAt(s.fields, loc.fieldIndex + 1, copy) } : s)) }));
    onSelect({ kind: "field", id: copy.id });
  };

  const addChild = (groupId: string, type: FieldType) => {
    const child = newField(type, allKeys(draft));
    updateField(groupId, (g) => ({ ...g, fields: [...(g.fields ?? []), child] }));
    setAutoKey(child.id, true);
    onSelect({ kind: "field", id: child.id });
  };

  const updateSection = (id: string, patch: Partial<FormSection>) => update((schema) => ({ sections: schema.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  const addSection = () => {
    const section = newSection(draft.sections.length);
    update((schema) => ({ sections: [...schema.sections, section] }));
    onSelect({ kind: "section", id: section.id });
  };

  const moveSection = (index: number, dir: -1 | 1) => update((schema) => ({ sections: arrayMove(schema.sections, index, index + dir) }));

  const deleteSection = (id: string) => {
    const section = draft.sections.find((s) => s.id === id);
    if (section?.fields.length && !window.confirm(`Delete "${section.title}" and its ${section.fields.length} field(s)?`)) return;
    update((schema) => ({ sections: schema.sections.filter((s) => s.id !== id) }));
    onSelect(null);
  };

  // ---------- drag & drop ----------
  const onDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id);
    if (id.startsWith(PALETTE_PREFIX)) setDragging({ type: "palette", fieldType: id.slice(PALETTE_PREFIX.length) as FieldType });
    else {
      const loc = findField(draft, id);
      if (loc) setDragging({ type: "field", field: loc.field });
    }
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    let target: { sectionIndex: number; index: number } | null = null;
    if (overId.startsWith(SECTION_DROP_PREFIX)) {
      const si = draft.sections.findIndex((s) => `${SECTION_DROP_PREFIX}${s.id}` === overId);
      if (si >= 0) target = { sectionIndex: si, index: draft.sections[si].fields.length };
    } else {
      const loc = findField(draft, overId);
      if (loc && !loc.parent) target = { sectionIndex: loc.sectionIndex, index: loc.fieldIndex };
    }
    if (!target) return;

    if (activeId.startsWith(PALETTE_PREFIX)) {
      addField(activeId.slice(PALETTE_PREFIX.length) as FieldType, target);
      return;
    }
    const from = findField(draft, activeId);
    if (!from || from.parent || activeId === overId) return;
    const to = target;
    update((schema) => {
      if (from.sectionIndex === to.sectionIndex) {
        const fields = schema.sections[to.sectionIndex].fields;
        const toIndex = Math.min(to.index, fields.length - 1);
        return { sections: schema.sections.map((s, i) => (i === to.sectionIndex ? { ...s, fields: arrayMove(fields, from.fieldIndex, toIndex) } : s)) };
      }
      return {
        sections: schema.sections.map((s, i) => {
          if (i === from.sectionIndex) return { ...s, fields: s.fields.filter((f) => f.id !== activeId) };
          if (i === to.sectionIndex) return { ...s, fields: insertAt(s.fields, to.index, from.field) };
          return s;
        }),
      };
    });
  };

  return (
    <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)_360px]">
        <aside className="lg:sticky lg:top-[4.5rem] lg:self-start" aria-label="Field types">
          <FieldPalette onAdd={(type) => addField(type)} />
        </aside>

        <div className="min-w-0 space-y-3">
          <IssuesPanel issues={issues} schema={draft} onLocate={onSelect} />
          <BuilderCanvas
            sections={draft.sections}
            selection={selection}
            issueKeys={targets.keys}
            issueSections={targets.sections}
            onSelect={onSelect}
            onAddSection={addSection}
            onMoveSection={moveSection}
            onDeleteSection={deleteSection}
            onDuplicateField={duplicateField}
            onDeleteField={deleteField}
          />
        </div>

        <aside ref={propertiesRef} aria-label="Properties" className="scroll-mt-4 self-start rounded-xl border border-border bg-surface shadow-xs lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100vh-5.5rem)] lg:overflow-y-auto">
          {location ? (
            <FieldProperties
              key={location.field.id}
              schema={draft}
              location={location}
              autoKey={autoKeyIds.has(location.field.id)}
              onUpdate={(fn) => updateField(location.field.id, fn)}
              onKeyEdited={() => setAutoKey(location.field.id, false)}
              onDelete={() => deleteField(location.field.id)}
              onSelectField={(id) => onSelect({ kind: "field", id })}
              onAddChild={(type) => addChild(location.field.id, type)}
            />
          ) : sectionIndex >= 0 ? (
            <SectionProperties
              key={draft.sections[sectionIndex].id}
              schema={draft}
              section={draft.sections[sectionIndex]}
              index={sectionIndex}
              onChange={(patch) => updateSection(draft.sections[sectionIndex].id, patch)}
              onDelete={() => deleteSection(draft.sections[sectionIndex].id)}
            />
          ) : (
            <>
              <FormSettings meta={meta} onChange={onMetaChange} />
              <p className="flex items-center gap-2 border-t border-border px-4 py-3 text-xs text-muted">
                <MousePointerClick className="h-4 w-4 shrink-0" aria-hidden /> Select a field or section on the canvas to edit its properties.
              </p>
            </>
          )}
        </aside>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragging?.type === "field" && (
          <div className="rounded-md border border-primary bg-surface p-2 shadow-lg">
            <FieldCardBody field={dragging.field} />
          </div>
        )}
        {dragging?.type === "palette" && (
          <div className="rounded-md border border-primary bg-primary-soft px-3 py-2 text-sm font-medium text-primary shadow-lg">{FIELD_TYPE_META[dragging.fieldType].label}</div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
