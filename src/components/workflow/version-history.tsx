"use client";

import { History } from "lucide-react";
import { useResource } from "@/components/admin/use-resource";
import { Alert, Badge, Card, CardHeader, EmptyState, LoadingBlock } from "@/components/ui";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { WorkflowVersionRow } from "./types";

/** `refreshKey` changes after each publish so the list reloads. */
export function VersionHistory({ workflowId, refreshKey }: { workflowId: string; refreshKey: number }) {
  const versions = useResource(`${workflowId}:${refreshKey}`, () => api.get<WorkflowVersionRow[]>(`/workflows/${workflowId}/versions`));

  return (
    <Card>
      <CardHeader title="Version history" description="Published versions are immutable. In-flight claims stay on the version they started with; new claims use the latest." />
      {versions.loading ? (
        <LoadingBlock label="Loading versions…" rows={3} />
      ) : versions.error ? (
        <div className="p-4">
          <Alert tone="danger">{versions.error}</Alert>
        </div>
      ) : !versions.data?.length ? (
        <EmptyState title="Not published yet" description="Publish the draft to make this workflow available to products and new claims." />
      ) : (
        <ol className="divide-y divide-border">
          {versions.data.map((v, i) => (
            <li key={v._id} className="flex items-start gap-3 px-4 py-3">
              <History className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">v{v.version}</span>
                  {i === 0 && <Badge tone="success">Latest</Badge>}
                  <Badge tone={v.claimCount ? "info" : "neutral"}>
                    {v.claimCount} claim{v.claimCount === 1 ? "" : "s"}
                  </Badge>
                  <span className="text-xs text-muted">{v.definition?.stages?.length ?? 0} stages</span>
                </div>
                <p className="mt-0.5 text-sm text-text/90">{v.changelog || <span className="text-muted">No changelog</span>}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {dateTime(v.publishedAt)}
                  {v.publishedBy?.name ? ` · ${v.publishedBy.name}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
