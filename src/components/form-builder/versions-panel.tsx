"use client";

import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Alert, Badge, Card, CardHeader, EmptyState, LoadingBlock } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { FormVersionRow } from "./model";

/** Immutable published versions. `reloadKey` changes after each publish. */
export function VersionsPanel({ formId, reloadKey }: { formId: string; reloadKey: number }) {
  const [versions, setVersions] = useState<FormVersionRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    api
      .get<FormVersionRow[]>(`/forms/${formId}/versions`)
      .then((rows) => active && setVersions(rows))
      .catch((err) => active && setError(errorText(err)));
    return () => {
      active = false;
    };
  }, [formId, reloadKey]);

  return (
    <Card>
      <CardHeader title="Version history" description="Every publish freezes an immutable version." />
      <div className="px-4 pt-4">
        <Alert tone="info">
          <span className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
            Claims stay on the version they were started with. Publishing a new version only affects claims created afterwards.
          </span>
        </Alert>
      </div>
      {error && (
        <div className="p-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      {!versions && !error && <LoadingBlock label="Loading versions…" rows={3} />}
      {versions && versions.length === 0 && <EmptyState title="Not published yet" description="Publish the draft to make it available to products and customers." />}
      {versions && versions.length > 0 && (
        <ol className="divide-y divide-border">
          {versions.map((v, i) => (
            <li key={v._id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <Badge tone={i === 0 ? "primary" : "neutral"}>v{v.version}</Badge>
              <div className="min-w-0 flex-1">
                <p className="text-sm">{v.changelog || <span className="text-muted">No changelog</span>}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {dateTime(v.publishedAt)} · {v.publishedBy?.name ?? "Unknown"}
                  {i === 0 && " · current"}
                </p>
              </div>
              <span className="text-xs text-muted tabular">
                {v.claimCount} claim{v.claimCount === 1 ? "" : "s"} on this version
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
