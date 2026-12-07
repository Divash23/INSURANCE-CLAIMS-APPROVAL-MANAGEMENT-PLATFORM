"use client";

import { AlertTriangle, ArrowDown, ArrowUp, GitFork, Plus, Trash2 } from "lucide-react";
import type { WorkflowStage } from "@shared/types";
import { Button, Card, CardHeader, cn } from "@/components/ui";
import { ROLE_SHORT } from "./types";

export function StageList({
  stages,
  selected,
  issueCounts,
  onSelect,
  onAdd,
  onMove,
  onDelete,
}: {
  stages: WorkflowStage[];
  selected: number;
  issueCounts: Map<number, number>;
  onSelect: (index: number) => void;
  onAdd: () => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDelete: (index: number) => void;
}) {
  return (
    <Card>
      <CardHeader
        title="Stages"
        description="Claims move top to bottom; conditional stages are skipped when their entry rule fails."
        actions={
          <Button size="sm" variant="secondary" onClick={onAdd} disabled={stages.length >= 12}>
            <Plus className="h-3.5 w-3.5" /> Add stage
          </Button>
        }
      />
      <ol className="divide-y divide-border">
        {stages.map((stage, i) => {
          const issues = issueCounts.get(i) ?? 0;
          return (
            <li key={i} className={cn("flex items-center gap-2 px-3 py-2", i === selected && "bg-primary-soft/60")}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={i === selected ? "true" : undefined}
                className="flex min-w-0 flex-1 items-center gap-3 rounded text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <span className={cn("tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", i === selected ? "bg-primary text-primary-fg" : "bg-surface-2 text-muted")}>{i + 1}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                    {stage.name || "Untitled stage"}
                    {i > 0 && stage.entryCondition?.conditions.length ? <GitFork className="h-3.5 w-3.5 shrink-0 text-info" aria-label="Conditional" /> : null}
                    {issues > 0 && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-danger" aria-label={`${issues} issues`} />}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {stage.type === "approval" ? "Approval" : "Review"} · {ROLE_SHORT[stage.assigneeRole]}
                    {stage.requiredApprovals > 1 ? ` ×${stage.requiredApprovals}` : ""} · {stage.slaHours}h
                  </span>
                </span>
              </button>
              <div className="flex shrink-0 items-center">
                <button type="button" className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30" disabled={i === 0} onClick={() => onMove(i, -1)} aria-label={`Move ${stage.name} up`}>
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30" disabled={i === stages.length - 1} onClick={() => onMove(i, 1)} aria-label={`Move ${stage.name} down`}>
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button type="button" className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30" disabled={stages.length <= 1} onClick={() => onDelete(i)} aria-label={`Delete ${stage.name}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
