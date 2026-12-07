"use client";

import { CircleCheck, OctagonAlert } from "lucide-react";
import type { SchemaIssue } from "@shared/form-engine";
import type { FormSchema } from "@shared/types";
import type { Selection } from "./model";

/** Maps an analyzer path (`sections[0].fields[2]`, `sections[1]` or a field key) to something selectable. */
export function locateIssue(schema: FormSchema, path: string): Selection {
  const m = /^sections\[(\d+)\](?:\.fields\[(\d+)\])?(?:\.fields\[(\d+)\])?/.exec(path);
  if (m) {
    const section = schema.sections[Number(m[1])];
    if (!section) return null;
    if (m[2] === undefined) return { kind: "section", id: section.id };
    const field = section.fields[Number(m[2])];
    const child = m[3] !== undefined ? field?.fields?.[Number(m[3])] : undefined;
    return field ? { kind: "field", id: (child ?? field).id } : { kind: "section", id: section.id };
  }
  for (const s of schema.sections) {
    for (const f of s.fields) {
      if (f.key === path) return { kind: "field", id: f.id };
      const child = f.fields?.find((c) => c.key === path);
      if (child) return { kind: "field", id: child.id };
    }
  }
  return null;
}

/** Field keys and section indexes that currently have an issue (used to outline cards on the canvas). */
export function issueTargets(schema: FormSchema, issues: SchemaIssue[]): { keys: Set<string>; sections: Set<number> } {
  const keys = new Set<string>();
  const sections = new Set<number>();
  for (const issue of issues) {
    const target = locateIssue(schema, issue.path);
    if (target?.kind === "section") sections.add(schema.sections.findIndex((s) => s.id === target.id));
    if (target?.kind === "field") {
      for (const s of schema.sections) {
        for (const f of s.fields) {
          if (f.id === target.id) keys.add(f.key);
          f.fields?.forEach((c) => c.id === target.id && keys.add(c.key));
        }
      }
    }
  }
  return { keys, sections };
}

export function IssuesPanel({ issues, schema, onLocate }: { issues: SchemaIssue[]; schema: FormSchema; onLocate: (s: Selection) => void }) {
  if (!issues.length) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-sm" role="status">
        <CircleCheck className="h-4 w-4 text-success" aria-hidden /> No issues — this form can be published.
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-danger/30 bg-danger-soft" role="status">
      <p className="flex items-center gap-2 px-3 pt-2 text-sm font-medium">
        <OctagonAlert className="h-4 w-4 text-danger" aria-hidden />
        {issues.length} issue{issues.length > 1 ? "s" : ""} must be fixed before publishing
      </p>
      <ul className="max-h-48 space-y-0.5 overflow-y-auto px-2 py-2">
        {issues.map((issue, i) => {
          const target = locateIssue(schema, issue.path);
          return (
            <li key={`${issue.path}-${i}`}>
              <button type="button" disabled={!target} onClick={() => onLocate(target)} className="w-full rounded px-2 py-1 text-left text-xs hover:bg-surface/60 disabled:cursor-default">
                {issue.message}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
