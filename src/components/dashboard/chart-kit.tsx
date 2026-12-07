"use client";

import type { ClaimStatus } from "@shared/types";
import { Card, CardHeader, EmptyState } from "@/components/ui";

/**
 * Small chart toolkit shared by the dashboard and reports pages.
 * Colors are CSS variables from globals.css so every chart follows light/dark mode.
 */

export const CHART_COLORS = {
  primary: "var(--primary)",
  success: "var(--success)",
  danger: "var(--danger)",
  warning: "var(--warning)",
  info: "var(--info)",
  violet: "var(--violet)",
  muted: "var(--muted)",
  grid: "var(--border)",
  surface: "var(--surface)",
} as const;

/** Mirrors the StatusBadge tones so a status reads the same in a badge and in a chart. */
export const STATUS_COLORS: Record<ClaimStatus, string> = {
  draft: CHART_COLORS.muted,
  submitted: CHART_COLORS.primary,
  under_review: CHART_COLORS.info,
  info_requested: CHART_COLORS.warning,
  pending_approval: CHART_COLORS.violet,
  approved: CHART_COLORS.success,
  rejected: CHART_COLORS.danger,
  withdrawn: CHART_COLORS.muted,
};

/** Recessive axes: muted ticks, no axis/tick lines. */
export const AXIS_PROPS = {
  tick: { fill: "var(--muted)", fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export const GRID_PROPS = { stroke: "var(--border)", strokeDasharray: "3 3", vertical: false } as const;

export const CURSOR_FILL = { fill: "var(--surface-2)" } as const;

/** "36 h" below two days, "3.5 days" above. */
export function formatHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return "—";
  if (hours < 48) return `${Math.round(hours * 10) / 10} h`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-IN").format(value);
}

// ---------- Card wrapper ----------
export function ChartCard({
  title,
  description,
  isEmpty,
  emptyText = "No data for the selected filters.",
  legend,
  height = 260,
  children,
  className,
}: {
  title: string;
  description?: string;
  isEmpty?: boolean;
  emptyText?: string;
  legend?: Array<{ label: string; color: string }>;
  height?: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader title={title} description={description} actions={!isEmpty && legend ? <ChartLegend items={legend} /> : undefined} />
      {isEmpty ? (
        <EmptyState title="Nothing to chart yet" description={emptyText} />
      ) : (
        <div className="px-2 pb-3 pt-4" style={{ height }}>
          {children}
        </div>
      )}
    </Card>
  );
}

export function ChartLegend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: item.color }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

// ---------- Tooltip ----------
interface TooltipEntry {
  name?: string | number;
  value?: string | number | ReadonlyArray<string | number>;
  color?: string;
  fill?: string;
  stroke?: string;
  dataKey?: string | number | ((obj: unknown) => unknown);
}

/**
 * Passed to recharts as `content={<ChartTooltip … />}` — recharts injects active/payload/label.
 * Text stays in text tokens; the colored swatch carries series identity.
 */
export function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter = (v) => formatCount(v),
  labelFormatter,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry>;
  label?: string | number;
  valueFormatter?: (value: number, name: string) => string;
  labelFormatter?: (label: string) => string;
}) {
  if (!active || !payload?.length) return null;
  const heading = label === undefined ? "" : labelFormatter ? labelFormatter(String(label)) : String(label);
  return (
    <div className="min-w-36 rounded-md border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      {heading && <p className="mb-1 font-medium text-text">{heading}</p>}
      <ul className="space-y-0.5">
        {payload.map((entry, i) => {
          const name = String(entry.name ?? "");
          const raw = Array.isArray(entry.value) ? entry.value[0] : entry.value;
          const num = typeof raw === "number" ? raw : Number(raw);
          return (
            <li key={`${name}-${i}`} className="flex items-center justify-between gap-4 text-muted">
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: entry.color ?? entry.fill ?? entry.stroke }} />
                {name}
              </span>
              <span className="tabular font-medium text-text">{Number.isFinite(num) ? valueFormatter(num, name) : String(raw ?? "—")}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Screen-reader table mirroring a chart, so the data is never conveyed by color/geometry alone. */
export function SrDataTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: Array<Array<string | number>> }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
