"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";
import { Plus } from "lucide-react";
import { CLAIM_STATUSES, type ClaimStatus } from "@shared/types";
import { ClaimsFilters, FILTER_KEYS, type ClaimFilterValues } from "@/components/claim/claims-filters";
import { ClaimsTable, type SortField, type SortState } from "@/components/claim/claims-table";
import type { ClaimListItem } from "@/components/claim/types";
import { useFetch } from "@/components/dashboard/use-fetch";
import { Alert, Card, EmptyState, LoadingBlock, PageHeader, Pagination } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/format";

const PAGE_SIZE = 20;
const SORT_FIELDS: SortField[] = ["claimNumber", "customerName", "amountRequested", "submittedAt", "createdAt", "currentStage.dueAt", "status"];
/** Fields where "first click" should mean ascending (A→Z, soonest due first). */
const ASC_FIRST: SortField[] = ["claimNumber", "customerName", "currentStage.dueAt", "status"];

export default function ClaimsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading claims…" variant="table" rows={8} />}>
      <ClaimsPageBody />
    </Suspense>
  );
}

function ClaimsPageBody() {
  const { user } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const isCustomer = user?.role === "customer";
  const mine = !isCustomer && params.get("mine") === "true";

  const page = Math.max(1, Number(params.get("page")) || 1);
  const sortByParam = params.get("sortBy") as SortField | null;
  const sort: SortState = {
    sortBy: sortByParam && SORT_FIELDS.includes(sortByParam) ? sortByParam : mine ? "currentStage.dueAt" : "createdAt",
    sortOrder: params.get("sortOrder") === "asc" || (!params.get("sortOrder") && mine && !sortByParam) ? "asc" : "desc",
  };
  const filters: ClaimFilterValues = {
    search: params.get("search") ?? "",
    status: (params.get("status") ?? "").split(",").filter((s): s is ClaimStatus => (CLAIM_STATUSES as readonly string[]).includes(s)),
    insuranceType: params.get("insuranceType") ?? "",
    priority: params.get("priority") ?? "",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    minAmount: params.get("minAmount") ?? "",
    maxAmount: params.get("maxAmount") ?? "",
    overdue: params.get("overdue") === "true",
  };

  /** Writes a patch into the URL (replace, no scroll). Any filter change resets to page 1. */
  const update = useCallback(
    (patch: Record<string, string | undefined>, resetPage = true) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === "") next.delete(key);
        else next.set(key, value);
      }
      if (resetPage) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const clearFilters = () => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])));

  const onSort = (field: SortField) => {
    const order = sort.sortBy === field ? (sort.sortOrder === "asc" ? "desc" : "asc") : ASC_FIRST.includes(field) ? "asc" : "desc";
    update({ sortBy: field, sortOrder: order });
  };

  const invalidAmounts = Boolean(filters.minAmount && filters.maxAmount && Number(filters.minAmount) > Number(filters.maxAmount));
  const query = {
    page,
    limit: PAGE_SIZE,
    sortBy: sort.sortBy,
    sortOrder: sort.sortOrder,
    search: filters.search || undefined,
    status: filters.status.length ? filters.status : undefined,
    insuranceType: filters.insuranceType || undefined,
    priority: filters.priority || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
    minAmount: invalidAmounts ? undefined : filters.minAmount || undefined,
    maxAmount: invalidAmounts ? undefined : filters.maxAmount || undefined,
    mine: mine || undefined,
    overdue: (!isCustomer && filters.overdue) || undefined,
  };

  const { data, error, loading, reload } = useFetch(JSON.stringify(query), () => api.page<ClaimListItem>("/claims", query));
  const rows = data?.data ?? [];
  const anyFilter = FILTER_KEYS.some((k) => params.get(k));

  const title = mine ? "My queue" : isCustomer ? "My claims" : "Claims";
  const description = mine
    ? `Claims waiting for a ${user ? ROLE_LABELS[user.role].toLowerCase() : "staff"} decision, most urgent first`
    : isCustomer
      ? "Track your submitted claims and finish your drafts"
      : "All submitted claims in your organization";

  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        actions={
          isCustomer ? (
            <Link href="/claims/new" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:opacity-90">
              <Plus className="h-4 w-4" aria-hidden /> New claim
            </Link>
          ) : undefined
        }
      />

      <ClaimsFilters values={filters} onChange={update} onClear={clearFilters} isCustomer={isCustomer} />

      {error && (
        <div className="mb-4">
          <Alert tone="danger" title="Could not load claims">
            {error}{" "}
            <button className="font-medium underline" onClick={reload}>
              Try again
            </button>
          </Alert>
        </div>
      )}

      <Card className="min-w-0">
        {!data && loading ? (
          <LoadingBlock label="Loading claims…" variant="table" rows={8} />
        ) : rows.length === 0 && !error ? (
          anyFilter ? (
            <EmptyState
              title="No claims match these filters"
              description="Try a different search term or clear some filters."
              action={
                <button className="text-sm font-medium text-primary hover:underline" onClick={clearFilters}>
                  Clear filters
                </button>
              }
            />
          ) : mine ? (
            <EmptyState title="Your queue is empty" description="No claims are waiting for your role right now. New assignments will appear here." />
          ) : isCustomer ? (
            <EmptyState
              title="You haven't filed any claims yet"
              description="Start a claim against one of your policies — you can save it as a draft and finish later."
              action={
                <Link href="/claims/new" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:opacity-90">
                  <Plus className="h-4 w-4" aria-hidden /> New claim
                </Link>
              }
            />
          ) : (
            <EmptyState title="No claims yet" description="Submitted claims will appear here." />
          )
        ) : rows.length > 0 ? (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
            <ClaimsTable rows={rows} sort={sort} onSort={onSort} isCustomer={isCustomer} />
            <Pagination pagination={data?.pagination} onPage={(p) => update({ page: p > 1 ? String(p) : undefined }, false)} />
          </div>
        ) : null}
      </Card>
    </div>
  );
}
