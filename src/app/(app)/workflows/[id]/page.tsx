"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useResource } from "@/components/admin/use-resource";
import { Alert, Button, LoadingBlock } from "@/components/ui";
import { WorkflowBuilder } from "@/components/workflow/workflow-builder";
import type { WorkflowDetail } from "@/components/workflow/types";
import { api } from "@/lib/api";

export default function WorkflowBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const wf = useResource(id ?? null, () => api.get<WorkflowDetail>(`/workflows/${id}`));

  return (
    <div>
      <Link href="/workflows" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="h-4 w-4" /> All workflows
      </Link>
      {wf.loading && !wf.data ? (
        <LoadingBlock label="Loading workflow…" variant="builder" />
      ) : wf.error || !wf.data ? (
        <div className="space-y-3">
          <Alert tone="danger" title="Could not load workflow">
            {wf.error ?? "Workflow not found"}
          </Alert>
          <Button variant="secondary" size="sm" onClick={wf.reload}>
            Try again
          </Button>
        </div>
      ) : (
        <WorkflowBuilder key={wf.data._id} workflow={wf.data} onSaved={(next) => wf.setData(next)} />
      )}
    </div>
  );
}
