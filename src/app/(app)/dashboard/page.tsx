"use client";

import Link from "next/link";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Alert, Button, EmptyState, LoadingBlock, PageHeader } from "@/components/ui";
import { ClaimsByStatusChart, ClaimsByTypeChart, TrendChart } from "@/components/dashboard/dashboard-charts";
import { DeadlinesTable } from "@/components/dashboard/deadlines-table";
import { InsightFilters, insightQuery } from "@/components/dashboard/insight-filters";
import { StatTiles } from "@/components/dashboard/stat-tiles";
import { EMPTY_INSIGHT_FILTERS, type DashboardData, type InsightFilterState } from "@/components/dashboard/types";
import { useFetch } from "@/components/dashboard/use-fetch";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function DashboardPage() {
  const { user, can } = useAuth();
  const [filters, setFilters] = useState<InsightFilterState>(EMPTY_INSIGHT_FILTERS);
  const query = insightQuery(filters);
  const { data, error, loading, reload } = useFetch(JSON.stringify(query), () => api.get<DashboardData>("/dashboard", query));
  const currency = user?.organization?.currency ?? "INR";
  const isPlatform = user?.role === "super_admin";

  if (user && !can("dashboard:view")) {
    return <EmptyState title="Dashboard unavailable" description="Your role does not have access to the claims dashboard." action={<Link href="/claims" className="text-sm font-medium text-primary hover:underline">Go to my claims</Link>} />;
  }

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={isPlatform ? "Claims activity across organizations" : `Claims overview for ${user?.organization?.name ?? "your organization"}`}
        actions={
          <Button variant="secondary" size="sm" onClick={reload} loading={loading && Boolean(data)} aria-label="Refresh dashboard">
            {!(loading && data) && <RefreshCw className="h-3.5 w-3.5" />} Refresh
          </Button>
        }
      />
      <InsightFilters value={filters} onChange={setFilters} />

      {error && (
        <div className="mb-6">
          <Alert tone="danger" title="Could not load the dashboard">
            {error}{" "}
            <button className="font-medium underline" onClick={reload}>
              Try again
            </button>
          </Alert>
        </div>
      )}

      {!data && loading ? (
        <LoadingBlock label="Loading dashboard…" variant="dashboard" />
      ) : data ? (
        <div className={loading ? "space-y-6 opacity-60 transition-opacity" : "space-y-6 transition-opacity"} aria-busy={loading}>
          <StatTiles data={data} currency={currency} />
          <div className="grid gap-6 xl:grid-cols-2">
            <TrendChart rows={data.trend} />
            <ClaimsByTypeChart rows={data.byType} currency={currency} />
          </div>
          <div className="grid gap-6 xl:grid-cols-3">
            <div className="xl:col-span-1">
              <ClaimsByStatusChart rows={data.byStatus} />
            </div>
            <div className="min-w-0 xl:col-span-2">
              <DeadlinesTable rows={data.deadlines} linkable={!isPlatform} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
