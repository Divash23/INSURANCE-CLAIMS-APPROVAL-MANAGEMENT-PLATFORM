"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FilePlus, ShieldCheck } from "lucide-react";
import type { Pagination as PaginationInfo } from "@shared/types";
import { Alert, Badge, Card, EmptyState, LoadingBlock, PageHeader, Pagination } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { date, money, titleCase } from "@/lib/format";
import { AdminPolicies } from "@/components/admin/policy-admin";
import { claimBlocker, type PolicyRow } from "./policy";

const STATUS_TONE = { active: "success", expired: "neutral", cancelled: "danger" } as const;

function CustomerPolicies() {
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? "INR";
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<PolicyRow[] | null>(null);
  const [pagination, setPagination] = useState<PaginationInfo>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setRows(null);
    api
      .page<PolicyRow>("/policies", { page, limit: 12, sortBy: "startDate", sortOrder: "desc" })
      .then((res) => {
        if (!active) return;
        setRows(res.data);
        setPagination(res.pagination);
      })
      .catch((err) => {
        if (!active) return;
        setError(errorText(err));
        setRows([]);
      });
    return () => {
      active = false;
    };
  }, [page]);

  return (
    <div>
      <PageHeader title="My policies" description="File a claim against any active policy." />
      {error && (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
      {rows === null ? (
        <LoadingBlock label="Loading policies…" variant="cards" />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState title="No policies yet" description="Policies you buy from your insurer will appear here." />
        </Card>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((p) => {
              const blocker = claimBlocker(p);
              return (
                <li key={p._id}>
                  <Card className="flex h-full flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                          <ShieldCheck className="h-5 w-5" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-semibold">{p.productId?.name ?? "Unknown product"}</h2>
                          <p className="font-mono text-xs text-muted">{p.policyNumber}</p>
                        </div>
                      </div>
                      <Badge tone={STATUS_TONE[p.status] ?? "neutral"}>{titleCase(p.status)}</Badge>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-muted">Sum insured</dt>
                        <dd className="tabular font-medium">{money(p.sumInsured, currency)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted">Type</dt>
                        <dd>{p.productId ? titleCase(p.productId.type) : "—"}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-xs text-muted">Cover period</dt>
                        <dd>
                          {date(p.startDate)} – {date(p.endDate)}
                        </dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex flex-1 items-end">
                      {blocker ? (
                        <p className="text-xs text-muted">{blocker} — claims cannot be filed.</p>
                      ) : (
                        <Link
                          href={`/claims/new?policyId=${p._id}`}
                          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-fg transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                        >
                          <FilePlus className="h-4 w-4" aria-hidden /> File a claim
                        </Link>
                      )}
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
          {pagination && pagination.totalPages > 1 && (
            <Card className="mt-4">
              <Pagination pagination={pagination} onPage={setPage} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export default function PoliciesPage() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === "customer" ? <CustomerPolicies /> : <AdminPolicies />;
}
