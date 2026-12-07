"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import type { Pagination as PaginationInfo } from "@shared/types";
import { CreateFormModal } from "@/components/form-builder/create-form-modal";
import type { FormListRow } from "@/components/form-builder/model";
import { Alert, Badge, Button, Card, EmptyState, Input, LoadingBlock, PageHeader, Pagination, Table, Tabs, Td, Th } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dateTime, titleCase } from "@/lib/format";

type View = "forms" | "templates";

export default function FormsPage() {
  const router = useRouter();
  const { can } = useAuth();
  const [view, setView] = useState<View>("forms");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<FormListRow[] | null>(null);
  const [pagination, setPagination] = useState<PaginationInfo>();
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await api.page<FormListRow>("/forms", { page, limit: 20, isTemplate: view === "templates", search: query || undefined, sortBy: "updatedAt", sortOrder: "desc" });
      setRows(res.data);
      setPagination(res.pagination);
    } catch (err) {
      setError(errorText(err));
      setRows([]);
    }
  }, [page, view, query]);

  useEffect(() => {
    setRows(null);
    void load();
  }, [load]);

  const canManage = can("forms:manage");

  return (
    <div>
      <PageHeader
        title="Claim forms"
        description="Design the dynamic forms customers fill in. Each publish creates an immutable version."
        actions={
          canManage && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New form
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-2">
          <Tabs<View>
            value={view}
            onChange={(v) => {
              setView(v);
              setPage(1);
            }}
            tabs={[
              { value: "forms", label: "Forms" },
              { value: "templates", label: "Templates" },
            ]}
          />
          <div className="relative mb-2 w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" aria-hidden />
            <Input aria-label="Search forms" placeholder="Search by name" className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {error && (
          <div className="p-4">
            <Alert tone="danger">{error}</Alert>
          </div>
        )}
        {rows === null ? (
          <LoadingBlock label="Loading forms…" variant="table" />
        ) : rows.length === 0 ? (
          <EmptyState
            title={query ? "No forms match your search" : view === "templates" ? "No templates yet" : "No forms yet"}
            description={view === "templates" ? "Mark a form as a reusable template when creating it." : "Create a form from scratch or from a template."}
            action={
              canManage && !query ? (
                <Button size="sm" onClick={() => setCreating(true)}>
                  <Plus className="h-4 w-4" /> New form
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Type</Th>
                  <Th>Published</Th>
                  <Th>Products</Th>
                  <Th>Updated</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f._id} className="hover:bg-surface-2/60">
                    <Td className="min-w-56">
                      <Link href={`/forms/${f._id}`} className="font-medium text-text hover:text-primary hover:underline">
                        {f.name}
                      </Link>
                      {f.description && <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-muted">{f.description}</p>}
                    </Td>
                    <Td>
                      <Badge>{titleCase(f.insuranceType)}</Badge>
                    </Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {f.latestVersion > 0 ? <Badge tone="primary">v{f.latestVersion}</Badge> : <Badge>Draft only</Badge>}
                        {f.hasUnpublishedChanges && f.latestVersion > 0 && <Badge tone="warning">Unpublished changes</Badge>}
                      </div>
                    </Td>
                    <Td className="text-sm">{f.products?.length ? <span className="line-clamp-2 max-w-xs">{f.products.join(", ")}</span> : <span className="text-muted">—</span>}</Td>
                    <Td className="whitespace-nowrap text-sm text-muted">{dateTime(f.updatedAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination pagination={pagination} onPage={setPage} />
          </>
        )}
      </Card>

      <CreateFormModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => router.push(`/forms/${id}`)} />
    </div>
  );
}
