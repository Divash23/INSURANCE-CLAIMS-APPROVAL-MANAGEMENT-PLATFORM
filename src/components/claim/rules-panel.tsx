"use client";

import { Flag, Scale, StickyNote } from "lucide-react";
import { Badge, Card, CardHeader } from "@/components/ui";
import { titleCase } from "@/lib/format";
import type { ClaimRecord } from "./types";

/** Business-rule outcomes evaluated at submission: matched rules, notes and flags. */
export function RulesPanel({ claim }: { claim: ClaimRecord }) {
  const matched = claim.ruleResults?.matched ?? [];
  const notes = claim.ruleResults?.notes ?? [];
  const flags = Object.entries(claim.flags ?? {}).filter(([, v]) => v !== false && v !== null && v !== "");
  const empty = !matched.length && !notes.length && !flags.length;

  return (
    <Card>
      <CardHeader title="Business rules" description="Evaluated when the claim was submitted" />
      {empty ? (
        <p className="px-4 py-4 text-sm text-muted">{claim.status === "draft" ? "Rules run when the claim is submitted." : "No rules matched this claim."}</p>
      ) : (
        <div className="space-y-4 px-4 py-4 text-sm">
          {matched.length > 0 && (
            <section>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <Scale className="h-3.5 w-3.5" aria-hidden /> Matched rules
              </h4>
              <ul className="space-y-2">
                {matched.map((r, i) => (
                  <li key={`${r.name}-${i}`} className="rounded-md border border-border px-3 py-2">
                    <p className="font-medium">{r.name}</p>
                    {r.reason && <p className="mt-0.5 text-xs text-muted">{r.reason}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {notes.length > 0 && (
            <section>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <StickyNote className="h-3.5 w-3.5" aria-hidden /> Notes
              </h4>
              <ul className="list-disc space-y-1 pl-5 text-text/90">
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </section>
          )}
          {flags.length > 0 && (
            <section>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                <Flag className="h-3.5 w-3.5" aria-hidden /> Flags
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {flags.map(([key, value]) => (
                  <Badge key={key} tone="warning">
                    {titleCase(key.replace(/([a-z])([A-Z])/g, "$1 $2"))}
                    {value !== true && `: ${String(value)}`}
                  </Badge>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </Card>
  );
}
