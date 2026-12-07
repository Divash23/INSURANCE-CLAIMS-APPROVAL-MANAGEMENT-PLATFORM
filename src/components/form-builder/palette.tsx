"use client";

import { useDraggable } from "@dnd-kit/core";
import { FIELD_TYPES, type FieldType } from "@shared/types";
import { cn } from "@/components/ui";
import { FIELD_TYPE_META } from "./model";

export const PALETTE_PREFIX = "palette:";

function PaletteItem({ type, onAdd }: { type: FieldType; onAdd: (type: FieldType) => void }) {
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: `${PALETTE_PREFIX}${type}`, data: { source: "palette", type } });
  const meta = FIELD_TYPE_META[type];
  const Icon = meta.icon;
  return (
    <button
      ref={setNodeRef}
      type="button"
      // Pointer drag only (no keyboard sensor): Enter/Space keep meaning "add" for keyboard users.
      onPointerDown={(e) => (listeners?.onPointerDown as ((event: React.PointerEvent) => void) | undefined)?.(e)}
      onClick={() => onAdd(type)}
      title={`${meta.label} — ${meta.hint}. Click to add or drag onto the canvas.`}
      className={cn(
        "flex w-full items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-left text-sm transition hover:border-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        isDragging && "opacity-40",
      )}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
      <span className="min-w-0">
        <span className="block truncate font-medium">{meta.label}</span>
        <span className="hidden truncate text-xs text-muted lg:block">{meta.hint}</span>
      </span>
    </button>
  );
}

/** Field types the admin can drag onto the canvas or click to append to the active section. */
export function FieldPalette({ onAdd }: { onAdd: (type: FieldType) => void }) {
  return (
    <div>
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Add field</h2>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
        {FIELD_TYPES.map((type) => (
          <PaletteItem key={type} type={type} onAdd={onAdd} />
        ))}
      </div>
      <p className="mt-2 hidden text-xs text-muted lg:block">Drag onto a section, or click to add to the selected section.</p>
    </div>
  );
}
