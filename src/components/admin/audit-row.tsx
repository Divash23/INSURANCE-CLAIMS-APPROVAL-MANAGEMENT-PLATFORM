"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge, Td, cn } from "@/components/ui";
import { dateTime, titleCase } from "@/lib/format";

export interface AuditEntry {
  _id: string;
  entityType: string;
  entityId: string;
  claimId: string | null;
  action: string;
  summary: string;
  actorName: string;
  actorRole: string;
  changes: Array<{ field: string; from: unknown; to: unknown }>;
  meta: Record<string, unknown>;
  createdAt: string;
}

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "∅";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function Value({ value, tone }: { value: unknown; tone: "from" | "to" }) {
  const text = show(value);
  return (
    <code
      title={text.length > 120 ? text : undefined}
      className={cn("break-all rounded px-1 py-0.5 font-mono text-xs", tone === "from" ? "bg-danger-soft text-danger line-through decoration-danger/40" : "bg-success-soft text-success")}
    >
      {text.length > 120 ? `${text.slice(0, 119)}…` : text}
    </code>
  );
}

export function AuditRow({ entry, expanded, onToggle, colSpan }: { entry: AuditEntry; expanded: boolean; onToggle: () => void; colSpan: number }) {
  const metaEntries = Object.entries(entry.meta ?? {});
  const hasDetail = entry.changes.length > 0 || metaEntries.length > 0;
  const detailId = `audit-${entry._id}`;
  return (
    <>
      <tr className={cn("align-top", expanded && "bg-surface-2/60")}>
        <Td className="w-8 pr-0">
          {hasDetail && (
            <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={detailId} aria-label={expanded ? "Hide details" : "Show details"} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text">
              <ChevronRight className={cn("h-4 w-4 transition", expanded && "rotate-90")} />
            </button>
          )}
        </Td>
        <Td className="whitespace-nowrap text-muted">{dateTime(entry.createdAt)}</Td>
        <Td>
          <p className="font-medium">{entry.actorName}</p>
          <p className="text-xs text-muted">{titleCase(entry.actorRole)}</p>
        </Td>
        <Td>
          <div className="flex flex-col items-start gap-1">
            <Badge tone="info">{titleCase(entry.entityType)}</Badge>
            <span className="font-mono text-xs text-muted">{entry.action}</span>
          </div>
        </Td>
        <Td className="min-w-64">
          <p>{entry.summary}</p>
          {entry.claimId && (
            <Link href={`/claims/${entry.claimId}`} className="text-xs font-medium text-primary hover:underline">
              View claim →
            </Link>
          )}
        </Td>
      </tr>
      {expanded && hasDetail && (
        <tr id={detailId} className="bg-surface-2/60">
          <td colSpan={colSpan} className="border-b border-border px-4 pb-4 pt-1">
            <div className="space-y-3 pl-8 text-sm">
              {entry.changes.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Changes</p>
                  <ul className="space-y-1.5">
                    {entry.changes.map((c, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{c.field}:</span>
                        <Value value={c.from} tone="from" />
                        <span className="text-muted" aria-label="changed to">
                          →
                        </span>
                        <Value value={c.to} tone="to" />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {metaEntries.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Details</p>
                  <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
                    {metaEntries.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted">{titleCase(k)}</dt>
                        <dd className="break-all font-mono text-xs leading-5">{show(v)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
