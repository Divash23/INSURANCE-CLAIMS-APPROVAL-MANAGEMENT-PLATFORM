"use client";

import { Plus, Trash2 } from "lucide-react";
import { PRIORITIES, type Priority, type RuleAction } from "@shared/types";
import { Button, Input, Select } from "@/components/ui";
import { titleCase } from "@/lib/format";
import { ACTION_LABELS, actionError, defaultAction } from "./types";

const TYPES = Object.keys(ACTION_LABELS) as Array<RuleAction["type"]>;

function parseFlagValue(raw: string): string | number | boolean {
  if (raw === "true") return true;
  if (raw === "false") return false;
  // Only convert when it round-trips, so typing "1." or "007" isn't mangled mid-edit.
  if (raw.trim() !== "" && String(Number(raw)) === raw) return Number(raw);
  return raw;
}

function ActionBody({ action, onChange, index }: { action: RuleAction; onChange: (a: RuleAction) => void; index: number }) {
  switch (action.type) {
    case "require_senior_approval":
      return <p className="text-xs text-muted">Sets the flag requiresSeniorApproval — workflow stages can route on it.</p>;
    case "set_priority":
      return (
        <Select aria-label="Priority" value={action.priority} onChange={(e) => onChange({ ...action, priority: e.target.value as Priority })}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {titleCase(p)}
            </option>
          ))}
        </Select>
      );
    case "add_note":
      return <Input aria-label="Note" placeholder="Note added to the claim timeline" maxLength={300} value={action.message} onChange={(e) => onChange({ ...action, message: e.target.value })} />;
    case "set_flag":
      return (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input aria-label="Flag name" placeholder="flagName" className="font-mono" maxLength={50} value={action.flag} onChange={(e) => onChange({ ...action, flag: e.target.value })} />
          <Input aria-label="Flag value" placeholder="true / 42 / text" value={String(action.value)} onChange={(e) => onChange({ ...action, value: parseFlagValue(e.target.value) })} />
        </div>
      );
    case "request_documents":
      return (
        <div className="space-y-2">
          {action.documents.map((doc, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                aria-label={`Document key ${i + 1} (action ${index + 1})`}
                placeholder="doc_key"
                className="font-mono"
                value={doc.key}
                onChange={(e) => onChange({ ...action, documents: action.documents.map((d, j) => (j === i ? { ...d, key: e.target.value } : d)) })}
              />
              <Input
                aria-label={`Document label ${i + 1} (action ${index + 1})`}
                placeholder="Label shown to claimant"
                value={doc.label}
                onChange={(e) => onChange({ ...action, documents: action.documents.map((d, j) => (j === i ? { ...d, label: e.target.value } : d)) })}
              />
              <button
                type="button"
                className="shrink-0 rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-30"
                disabled={action.documents.length <= 1}
                onClick={() => onChange({ ...action, documents: action.documents.filter((_, j) => j !== i) })}
                aria-label="Remove document"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <Button type="button" size="sm" variant="ghost" disabled={action.documents.length >= 10} onClick={() => onChange({ ...action, documents: [...action.documents, { key: "", label: "" }] })}>
            <Plus className="h-3.5 w-3.5" /> Document
          </Button>
        </div>
      );
  }
}

/** Editor for the whitelisted rule actions — actions produce data only, never run code. */
export function ActionsEditor({ actions, onChange, showErrors }: { actions: RuleAction[]; onChange: (a: RuleAction[]) => void; showErrors: boolean }) {
  return (
    <div className="space-y-3">
      {actions.map((action, i) => {
        const error = showErrors ? actionError(action) : null;
        return (
          <div key={i} className="space-y-2 rounded-md border border-border p-3">
            <div className="flex items-center gap-2">
              <Select aria-label={`Action ${i + 1} type`} className="flex-1" value={action.type} onChange={(e) => onChange(actions.map((a, j) => (j === i ? defaultAction(e.target.value as RuleAction["type"]) : a)))}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ACTION_LABELS[t]}
                  </option>
                ))}
              </Select>
              <button type="button" onClick={() => onChange(actions.filter((_, j) => j !== i))} className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Remove action ${i + 1}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <ActionBody action={action} index={i} onChange={(a) => onChange(actions.map((x, j) => (j === i ? a : x)))} />
            {error && <p className="text-xs text-danger">{error}</p>}
          </div>
        );
      })}
      {showErrors && actions.length === 0 && <p className="text-xs text-danger">Add at least one action</p>}
      <Button type="button" size="sm" variant="secondary" disabled={actions.length >= 10} onClick={() => onChange([...actions, defaultAction("require_senior_approval")])}>
        <Plus className="h-3.5 w-3.5" /> Add action
      </Button>
    </div>
  );
}
