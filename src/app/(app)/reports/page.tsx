"use client";

import { useId, useState } from "react";
import { Alert, EmptyState, Label, LoadingBlock, PageHeader, Select } from "@/components/ui";
import { InsightFilters, insightQuery } from "@/components/dashboard/insight-filters";
import { ProductReportTable } from "@/components/dashboard/product-report-table";
import { AmountsByProductChart, ApprovalRateChart, ProcessingDistributionChart, ProcessingTimeByProductChart, VolumeChart } from "@/components/dashboard/report-charts";
import { EMPTY_INSIGHT_FILTERS, type InsightFilterState, type ReportGroupBy, type ReportsData } from "@/components/dashboard/types";
import { useFetch } from "@/components/dashboard/use-fetch";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function ReportsPage() {
  const { user, can } = useAuth();
  const uid = useId();
  const [filters, setFilters] = useState<InsightFilterState>(EMPTY_INSIGHT_FILTERS);
  const [groupBy, setGroupBy] = useState<ReportGroupBy>("week");
  const query = { ...insightQuery(filters), groupBy };
  const { data, error, loading, reload } = useFetch(JSON.stringify(query), () => api.get<ReportsData>("/reports", query));
  const currency = user?.organization?.currency ?? "INR";

  if (user && !can("reports:view")) {
    return <EmptyState title="Reports unavailable" description="Your role does not have access to reports." />;
  }

  const csvName = `claims-by-product${filters.from ? `-${filters.from}` : ""}${filters.to ? `-to-${filters.to}` : ""}.csv`;

  return (
    <div>
      <PageHeader title="Reports" description="Claim volume, approval rates, payouts and processing times" />
      <InsightFilters
        value={filters}
        onChange={setFilters}
        extra={
          <div className="lg:w-36">
            <Label htmlFor={`${uid}-group`}>Group by</Label>
            <Select id={`${uid}-group`} value={groupBy} onChange={(e) => setGroupBy(e.target.value as ReportGroupBy)}>
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </Select>
          </div>
        }
      />

      {error && (
        <div className="mb-6">
          <Alert tone="danger" title="Could not load reports">
            {error}{" "}
            <button className="font-medium underline" onClick={reload}>
              Try again
            </button>
          </Alert>
        </div>
      )}

      {!data && loading ? (
        <LoadingBlock label="Building reports…" variant="charts" />
      ) : data ? (
        <div className={loading ? "space-y-6 opacity-60 transition-opacity" : "space-y-6 transition-opacity"} aria-busy={loading}>
          <VolumeChart rows={data.volume} groupBy={groupBy} />
          <div className="grid gap-6 xl:grid-cols-2">
            <ApprovalRateChart rows={data.byProduct} />
            <ProcessingTimeByProductChart rows={data.byProduct} />
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <AmountsByProductChart rows={data.byProduct} currency={currency} />
            <ProcessingDistributionChart rows={data.processingTime} />
          </div>
          <ProductReportTable rows={data.byProduct} currency={currency} csvName={csvName} />
        </div>
      ) : null}
    </div>
  );
}
