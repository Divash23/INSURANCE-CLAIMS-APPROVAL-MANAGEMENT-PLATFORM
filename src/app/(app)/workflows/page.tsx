"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GitBranch, Plus } from "lucide-react";
import { ListCard, SearchInput, useDebounced } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import { Badge, Button, EmptyState, PageHeader, Pagination, Table, Td, Th } from "@/components/ui";
import { NewWorkflowModal } from "@/components/workflow/workflow-modals";
import type { WorkflowSummary } from "@/components/workflow/types";
import { api } from "@/lib/api";
import { date } from "@/lib/format";

export default function WorkflowsPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useDebounced(search);
  const list = useResource(`${q}|${page}`, () => api.page<WorkflowSummary>("/workflows", { search: q, page, limit: 20, sortBy: "updatedAt" }));

  return (
    <div>
      <PageHeader
        title="Workflows"
        description="Approval routes that claims follow after submission. Edit a draft, simulate it, then publish a new version."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New workflow
          </Button>
        }
      />
      <ListCard
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        toolbar={
          <SearchInput
            label="Search workflows"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
          />
        }
        footer={<Pagination pagination={list.data?.pagination} onPage={setPage} />}
      >
        {!list.data?.data.length ? (
          <EmptyState
            title={q ? "No workflows match your search" : "No workflows yet"}
            description={q ? undefined : "Create a workflow to define who reviews and approves claims."}
            action={!q && <Button onClick={() => setCreating(true)}>New workflow</Button>}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Stages</Th>
                <Th>Version</Th>
                <Th>Products</Th>
                <Th>Updated</Th>
              </tr>
            </thead>
            <tbody>
              {list.data.data.map((wf) => (
                <tr key={wf._id} className="hover:bg-surface-2/60">
                  <Td>
                    <Link href={`/workflows/${wf._id}`} className="flex items-center gap-2 font-medium text-primary hover:underline">
                      <GitBranch className="h-4 w-4 shrink-0" aria-hidden /> {wf.name}
                    </Link>
                    {wf.description && <p className="mt-0.5 max-w-sm truncate text-xs text-muted">{wf.description}</p>}
                  </Td>
                  <Td className="tabular">{wf.stageCount}</Td>
                  <Td>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {wf.latestVersion ? <Badge tone="success">v{wf.latestVersion}</Badge> : <Badge>Unpublished</Badge>}
                      {wf.hasUnpublishedChanges && wf.latestVersion > 0 && <Badge tone="warning">Draft changes</Badge>}
                    </div>
                  </Td>
                  <Td>
                    {wf.products.length ? (
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {wf.products.map((p) => (
                          <Badge key={p} tone="info">
                            {p}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-muted">Not linked</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-muted">{date(wf.updatedAt)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListCard>
      <NewWorkflowModal open={creating} onClose={() => setCreating(false)} onCreated={(wf) => router.push(`/workflows/${wf._id}`)} />
    </div>
  );
}
