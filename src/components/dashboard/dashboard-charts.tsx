"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compactMoney, money, STATUS_LABELS, titleCase } from "@/lib/format";
import { AXIS_PROPS, CHART_COLORS, ChartCard, ChartTooltip, CURSOR_FILL, GRID_PROPS, SrDataTable, STATUS_COLORS } from "./chart-kit";
import type { DashboardData } from "./types";

export function ClaimsByStatusChart({ rows }: { rows: DashboardData["byStatus"] }) {
  const data = rows.map((r) => ({ ...r, label: STATUS_LABELS[r.status] ?? titleCase(r.status) }));
  return (
    <ChartCard title="Claims by status" description="Current status of claims in range" isEmpty={!data.length} height={Math.max(180, data.length * 40 + 30)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }} barCategoryGap={8}>
          <CartesianGrid {...GRID_PROPS} vertical horizontal={false} />
          <XAxis type="number" allowDecimals={false} {...AXIS_PROPS} />
          <YAxis type="category" dataKey="label" width={112} {...AXIS_PROPS} />
          <Tooltip cursor={CURSOR_FILL} content={<ChartTooltip />} />
          <Bar dataKey="count" name="Claims" radius={[0, 4, 4, 0]} maxBarSize={22}>
            {data.map((r) => (
              <Cell key={r.status} fill={STATUS_COLORS[r.status] ?? CHART_COLORS.muted} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <SrDataTable caption="Claims by status" columns={["Status", "Claims"]} rows={data.map((r) => [r.label, r.count])} />
    </ChartCard>
  );
}

export function ClaimsByTypeChart({ rows, currency }: { rows: DashboardData["byType"]; currency: string }) {
  const data = rows.map((r) => ({ ...r, label: r.type ? titleCase(r.type) : "Unknown" }));
  const legend = [
    { label: "Requested", color: CHART_COLORS.primary },
    { label: "Approved", color: CHART_COLORS.success },
  ];
  return (
    <ChartCard title="Amounts by insurance type" description="Requested vs approved" isEmpty={!data.length} legend={legend}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 4, right: 8 }} barGap={2}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis dataKey="label" {...AXIS_PROPS} interval={0} />
          <YAxis {...AXIS_PROPS} width={64} tickFormatter={(v: number) => compactMoney(v, currency)} />
          <Tooltip cursor={CURSOR_FILL} content={<ChartTooltip valueFormatter={(v) => money(v, currency)} />} />
          <Bar dataKey="requested" name="Requested" fill={CHART_COLORS.primary} radius={[4, 4, 0, 0]} maxBarSize={28} />
          <Bar dataKey="approved" name="Approved" fill={CHART_COLORS.success} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
      <SrDataTable
        caption="Amounts by insurance type"
        columns={["Type", "Claims", "Requested", "Approved"]}
        rows={data.map((r) => [r.label, r.count, money(r.requested, currency), money(r.approved, currency)])}
      />
    </ChartCard>
  );
}

/** Last 30 days in UTC (the server buckets by UTC day), gaps filled with zero. */
function last30Days(rows: DashboardData["trend"]) {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const out: Array<{ date: string; label: string; submitted: number; approved: number }> = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    const row = byDate.get(key);
    out.push({
      date: key,
      label: d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" }),
      submitted: row?.submitted ?? 0,
      approved: row?.approved ?? 0,
    });
  }
  return out;
}

export function TrendChart({ rows }: { rows: DashboardData["trend"] }) {
  const data = useMemo(() => last30Days(rows), [rows]);
  const legend = [
    { label: "Submitted", color: CHART_COLORS.primary },
    { label: "Approved", color: CHART_COLORS.success },
  ];
  return (
    <ChartCard title="Last 30 days" description="Claims submitted per day, and how many of those are now approved" isEmpty={!rows.length} emptyText="No claims were submitted in the last 30 days." legend={legend}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ left: 4, right: 12, top: 4 }}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis dataKey="label" {...AXIS_PROPS} minTickGap={24} />
          <YAxis {...AXIS_PROPS} allowDecimals={false} width={32} />
          <Tooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltip />} />
          <Line type="monotone" dataKey="submitted" name="Submitted" stroke={CHART_COLORS.primary} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: CHART_COLORS.surface, strokeWidth: 2 }} />
          <Line type="monotone" dataKey="approved" name="Approved" stroke={CHART_COLORS.success} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: CHART_COLORS.surface, strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
      <SrDataTable caption="Claims per day, last 30 days" columns={["Date", "Submitted", "Approved"]} rows={data.map((r) => [r.date, r.submitted, r.approved])} />
    </ChartCard>
  );
}
