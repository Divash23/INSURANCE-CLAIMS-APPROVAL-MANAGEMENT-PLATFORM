"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compactMoney, money } from "@/lib/format";
import { AXIS_PROPS, CHART_COLORS, ChartCard, ChartTooltip, CURSOR_FILL, formatHours, GRID_PROPS, SrDataTable } from "./chart-kit";
import type { ProductReportRow, ReportGroupBy, ReportsData } from "./types";

const PERIOD_LABEL: Record<ReportGroupBy, string> = { day: "day", week: "ISO week", month: "month" };

/** "2026-W14" / "2026-03" / "2026-03-14" → compact axis label. */
function periodLabel(period: string, groupBy: ReportGroupBy): string {
  if (groupBy === "week") return period.replace(/^\d{4}-/, "");
  if (groupBy === "month") {
    const [y, m] = period.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
  }
  return new Date(`${period}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" });
}

export function VolumeChart({ rows, groupBy }: { rows: ReportsData["volume"]; groupBy: ReportGroupBy }) {
  const data = rows.map((r) => ({ ...r, label: periodLabel(r.period, groupBy) }));
  const legend = [
    { label: "Submitted", color: CHART_COLORS.primary },
    { label: "Approved", color: CHART_COLORS.success },
    { label: "Rejected", color: CHART_COLORS.danger },
  ];
  const lineProps = { type: "monotone" as const, strokeWidth: 2, dot: data.length <= 1 ? { r: 4 } : false, activeDot: { r: 4, stroke: CHART_COLORS.surface, strokeWidth: 2 } };
  return (
    <ChartCard title="Claim volume" description={`Claims submitted per ${PERIOD_LABEL[groupBy]}, with their current outcome`} isEmpty={!data.length} legend={legend} height={280}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ left: 4, right: 12, top: 4 }}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis dataKey="label" {...AXIS_PROPS} minTickGap={20} />
          <YAxis {...AXIS_PROPS} allowDecimals={false} width={32} />
          <Tooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltip />} />
          <Line {...lineProps} dataKey="submitted" name="Submitted" stroke={CHART_COLORS.primary} />
          <Line {...lineProps} dataKey="approved" name="Approved" stroke={CHART_COLORS.success} />
          <Line {...lineProps} dataKey="rejected" name="Rejected" stroke={CHART_COLORS.danger} />
        </LineChart>
      </ResponsiveContainer>
      <SrDataTable caption="Claim volume" columns={["Period", "Submitted", "Approved", "Rejected"]} rows={data.map((r) => [r.period, r.submitted, r.approved, r.rejected])} />
    </ChartCard>
  );
}

function productLabel(r: ProductReportRow): string {
  return r.name ?? "Unknown product";
}

/** Horizontal bars read best with long product names; height grows with the number of products. */
function barHeight(count: number) {
  return Math.max(180, count * 36 + 40);
}

export function ApprovalRateChart({ rows }: { rows: ProductReportRow[] }) {
  const data = rows.filter((r) => r.approvalRate !== null).map((r) => ({ label: productLabel(r), rate: r.approvalRate ?? 0 }));
  return (
    <ChartCard title="Approval rate by product" description="Approved ÷ decided (approved + rejected)" isEmpty={!data.length} emptyText="No decided claims in range." height={barHeight(data.length)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} {...AXIS_PROPS} />
          <YAxis type="category" dataKey="label" width={130} {...AXIS_PROPS} />
          <Tooltip cursor={CURSOR_FILL} content={<ChartTooltip valueFormatter={(v) => `${v}%`} />} />
          <Bar dataKey="rate" name="Approval rate" fill={CHART_COLORS.success} radius={[0, 4, 4, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
      <SrDataTable caption="Approval rate by product" columns={["Product", "Approval rate"]} rows={data.map((r) => [r.label, `${r.rate}%`])} />
    </ChartCard>
  );
}

export function ProcessingTimeByProductChart({ rows }: { rows: ProductReportRow[] }) {
  const data = rows.filter((r) => r.avgProcessingHours !== null).map((r) => ({ label: productLabel(r), hours: r.avgProcessingHours ?? 0 }));
  return (
    <ChartCard title="Avg. processing time by product" description="Submission to decision" isEmpty={!data.length} emptyText="No decided claims in range." height={barHeight(data.length)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
          <XAxis type="number" tickFormatter={(v: number) => formatHours(v)} {...AXIS_PROPS} />
          <YAxis type="category" dataKey="label" width={130} {...AXIS_PROPS} />
          <Tooltip cursor={CURSOR_FILL} content={<ChartTooltip valueFormatter={(v) => formatHours(v)} />} />
          <Bar dataKey="hours" name="Avg. processing" fill={CHART_COLORS.violet} radius={[0, 4, 4, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
      <SrDataTable caption="Average processing time by product" columns={["Product", "Average processing time"]} rows={data.map((r) => [r.label, formatHours(r.hours)])} />
    </ChartCard>
  );
}

export function AmountsByProductChart({ rows, currency }: { rows: ProductReportRow[]; currency: string }) {
  const data = rows.map((r) => ({ label: productLabel(r), requested: r.requested, approved: r.approvedAmount }));
  const legend = [
    { label: "Requested", color: CHART_COLORS.primary },
    { label: "Approved", color: CHART_COLORS.success },
  ];
  return (
    <ChartCard title="Requested vs approved by product" isEmpty={!data.length} legend={legend} height={barHeight(data.length * 1.6)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }} barGap={2}>
          <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
          <XAxis type="number" tickFormatter={(v: number) => compactMoney(v, currency)} {...AXIS_PROPS} />
          <YAxis type="category" dataKey="label" width={130} {...AXIS_PROPS} />
          <Tooltip cursor={CURSOR_FILL} content={<ChartTooltip valueFormatter={(v) => money(v, currency)} />} />
          <Bar dataKey="requested" name="Requested" fill={CHART_COLORS.primary} radius={[0, 4, 4, 0]} maxBarSize={16} />
          <Bar dataKey="approved" name="Approved" fill={CHART_COLORS.success} radius={[0, 4, 4, 0]} maxBarSize={16} />
        </BarChart>
      </ResponsiveContainer>
      <SrDataTable caption="Requested vs approved by product" columns={["Product", "Requested", "Approved"]} rows={data.map((r) => [r.label, money(r.requested, currency), money(r.approved, currency)])} />
    </ChartCard>
  );
}

/** Fixed bucket order from the server's $bucket boundaries; missing buckets show as zero. */
const BUCKETS = ["< 1 day", "1–3 days", "3–7 days", "1–2 weeks", "> 2 weeks"];

export function ProcessingDistributionChart({ rows }: { rows: ReportsData["processingTime"] }) {
  const counts = new Map(rows.map((r) => [r.bucket, r.count]));
  const data = BUCKETS.map((bucket) => ({ bucket, count: counts.get(bucket) ?? 0 }));
  return (
    <ChartCard title="Processing time distribution" description="Decided claims by time to decision" isEmpty={!rows.length} emptyText="No decided claims in range.">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 4, right: 8 }}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis dataKey="bucket" {...AXIS_PROPS} interval={0} />
          <YAxis {...AXIS_PROPS} allowDecimals={false} width={32} />
          <Tooltip cursor={CURSOR_FILL} content={<ChartTooltip />} />
          <Bar dataKey="count" name="Claims" fill={CHART_COLORS.info} radius={[4, 4, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
      <SrDataTable caption="Processing time distribution" columns={["Time to decision", "Claims"]} rows={data.map((r) => [r.bucket, r.count])} />
    </ChartCard>
  );
}
