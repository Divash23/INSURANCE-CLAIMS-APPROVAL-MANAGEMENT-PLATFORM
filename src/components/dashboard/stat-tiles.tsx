"use client";

import { AlarmClock, Banknote, CheckCircle2, Clock3, FileStack, Hourglass, IndianRupee, XCircle } from "lucide-react";
import { Card, cn } from "@/components/ui";
import { compactMoney, money } from "@/lib/format";
import { formatCount, formatHours } from "./chart-kit";
import type { DashboardData } from "./types";

function pct(part: number, whole: number): string {
  return whole ? `${Math.round((part / whole) * 100)}%` : "—";
}

type MetricTone = "default" | "success" | "danger" | "warning";

function Metric({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  title,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  tone?: MetricTone;
  title?: string;
}) {
  return (
    <div className="bg-surface px-5 py-4">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
        <Icon
          aria-hidden
          className={cn("h-4 w-4", tone === "success" && "text-success", tone === "danger" && "text-danger", tone === "warning" && "text-warning", tone === "default" && "text-muted")}
        />
        {label}
      </p>
      <p title={title} className={cn("tabular mt-2 text-[26px] font-semibold leading-none tracking-tight", tone === "danger" && "text-danger", tone === "success" && "text-success")}>
        {value}
      </p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/** Thin stacked bar showing how the claims in range split across outcomes. */
function OutcomeBar({ totals }: { totals: DashboardData["totals"] }) {
  const parts = [
    { key: "approved", label: "Approved", value: totals.approved, color: "var(--success)" },
    { key: "pending", label: "Pending", value: totals.pending, color: "var(--violet)" },
    { key: "rejected", label: "Rejected", value: totals.rejected, color: "var(--danger)" },
    { key: "withdrawn", label: "Withdrawn", value: totals.withdrawn, color: "var(--border-strong)" },
  ].filter((p) => p.value > 0);
  const sum = parts.reduce((s, p) => s + p.value, 0);
  if (!sum) return null;
  return (
    <div className="border-t border-border bg-surface px-5 py-3.5">
      <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {parts.map((p) => (
          <span key={p.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.value / sum) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            {p.label}
            <span className="tabular font-medium text-text">{pct(p.value, sum)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatTiles({ data, currency }: { data: DashboardData; currency: string }) {
  const { totals, deadlineCounts } = data;
  const decided = totals.approved + totals.rejected;
  return (
    <div className="grid gap-4">
      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
          <Metric icon={FileStack} label="Total claims" value={formatCount(totals.total)} hint={totals.withdrawn ? `${formatCount(totals.withdrawn)} withdrawn` : "Submitted in range"} />
          <Metric icon={Hourglass} label="Pending" value={formatCount(totals.pending)} hint="Review, approval or info" />
          <Metric icon={CheckCircle2} tone="success" label="Approved" value={formatCount(totals.approved)} hint={`${pct(totals.approved, decided)} of decided`} />
          <Metric
            icon={XCircle}
            tone={totals.rejected ? "danger" : "default"}
            label="Rejected"
            value={formatCount(totals.rejected)}
            hint={`${pct(totals.rejected, decided)} of decided`}
          />
        </div>
        <OutcomeBar totals={totals} />
      </Card>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
          <Metric icon={currency === "INR" ? IndianRupee : Banknote} label="Requested" value={compactMoney(totals.requestedAmount, currency)} title={money(totals.requestedAmount, currency)} hint="Total amount claimed" />
          <Metric
            icon={Banknote}
            label="Approved value"
            value={compactMoney(totals.approvedAmount, currency)}
            title={money(totals.approvedAmount, currency)}
            hint={`${pct(totals.approvedAmount, totals.requestedAmount)} of requested`}
          />
          <Metric icon={Clock3} label="Avg. processing" value={formatHours(totals.avgProcessingHours)} hint="Submission to decision" />
          <Metric
            icon={AlarmClock}
            tone={deadlineCounts.overdue ? "danger" : "default"}
            label="Overdue"
            value={formatCount(deadlineCounts.overdue)}
            hint={<span className={deadlineCounts.dueSoon ? "font-medium text-warning" : undefined}>{formatCount(deadlineCounts.dueSoon)} more due in 48h</span>}
          />
        </div>
      </Card>
    </div>
  );
}
