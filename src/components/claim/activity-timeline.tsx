"use client";

import { ArrowRight } from "lucide-react";
import type { Role } from "@shared/types";
import { useFetch } from "@/components/dashboard/use-fetch";
import { Alert, Card, CardHeader, cn, EmptyState, LoadingBlock } from "@/components/ui";
import { api } from "@/lib/api";
import { dateTime, relative, ROLE_LABELS, titleCase } from "@/lib/format";
import type { AuditEntry } from "./types";

/** "claim.info_requested" → "Info requested"; "workflow.stage_entered" → "Stage entered". */
function actionLabel(action: string): string {
  const tail = action.split(".").pop() ?? action;
  const text = tail.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function actionTone(action: string): string {
  if (/approved|verified|forwarded|submitted/.test(action)) return "bg-success";
  if (/rejected|escalat|withdrawn/.test(action)) return "bg-danger";
  if (/info_requested|verification_changed/.test(action)) return "bg-warning";
  return "bg-primary";
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function roleLabel(role: string): string {
  if (role === "system") return "System";
  return ROLE_LABELS[role as Role] ?? titleCase(role);
}

/** Audit trail for the claim (newest first), including field-level from → to changes. */
export function ActivityTimeline({ claimId, refreshKey }: { claimId: string; refreshKey: number }) {
  const { data, error, loading, reload } = useFetch(`${claimId}:${refreshKey}`, () => api.get<AuditEntry[]>(`/claims/${claimId}/timeline`));

  return (
    <Card>
      <CardHeader title="Activity" description="Full audit trail for this claim" />
      {error ? (
        <div className="p-4">
          <Alert tone="danger" title="Could not load activity">
            {error}{" "}
            <button className="font-medium underline" onClick={reload}>
              Try again
            </button>
          </Alert>
        </div>
      ) : !data && loading ? (
        <LoadingBlock label="Loading activity…" rows={5} />
      ) : !data?.length ? (
        <EmptyState title="No activity yet" />
      ) : (
        <ol className="px-4 py-4">
          {data.map((entry, i) => (
            <li key={entry._id} className="relative flex gap-3 pb-5 last:pb-0">
              {i < data.length - 1 && <span aria-hidden className="absolute left-[5px] top-4 h-[calc(100%-0.5rem)] w-px bg-border" />}
              <span aria-hidden className={cn("relative mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-[var(--surface)]", actionTone(entry.action))} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-medium">{actionLabel(entry.action)}</span>
                  <time dateTime={entry.createdAt} title={dateTime(entry.createdAt)} className="text-xs text-muted">
                    {relative(entry.createdAt)}
                  </time>
                </p>
                {entry.summary && <p className="mt-0.5 break-words text-sm text-text/90">{entry.summary}</p>}
                <p className="mt-0.5 text-xs text-muted">
                  {entry.actorName} · {roleLabel(entry.actorRole)} · {dateTime(entry.createdAt)}
                </p>
                {entry.changes?.length > 0 && (
                  <ul className="mt-2 space-y-1 rounded-md border border-border bg-surface-2/50 p-2 text-xs">
                    {entry.changes.map((c, j) => (
                      <li key={`${c.field}-${j}`} className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{titleCase(c.field)}</span>
                        <span className="break-all rounded bg-danger-soft px-1.5 py-0.5 text-danger line-through decoration-1">{formatValue(c.from)}</span>
                        <ArrowRight className="h-3 w-3 text-muted" aria-label="changed to" />
                        <span className="break-all rounded bg-success-soft px-1.5 py-0.5 text-success">{formatValue(c.to)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
