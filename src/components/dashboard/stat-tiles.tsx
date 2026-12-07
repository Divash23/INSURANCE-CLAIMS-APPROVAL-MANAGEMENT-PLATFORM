"use client";

import { Stat } from "@/components/ui";
import { compactMoney, money } from "@/lib/format";
import { formatCount, formatHours } from "./chart-kit";
import type { DashboardData } from "./types";

function pct(part: number, whole: number): string {
  return whole ? `${Math.round((part / whole) * 100)}%` : "—";
}

export function StatTiles({ data, currency }: { data: DashboardData; currency: string }) {
  const { totals, deadlineCounts } = data;
  const decided = totals.approved + totals.rejected;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Total claims" value={formatCount(totals.total)} hint={totals.withdrawn ? `${formatCount(totals.withdrawn)} withdrawn` : "Submitted in range"} />
      <Stat label="Pending" value={formatCount(totals.pending)} hint="In review, approval or awaiting info" />
      <Stat label="Approved" value={formatCount(totals.approved)} tone="success" hint={`${pct(totals.approved, decided)} of decided claims`} />
      <Stat label="Rejected" value={formatCount(totals.rejected)} tone={totals.rejected ? "danger" : undefined} hint={`${pct(totals.rejected, decided)} of decided claims`} />
      <Stat label="Requested" value={<span title={money(totals.requestedAmount, currency)}>{compactMoney(totals.requestedAmount, currency)}</span>} hint="Total amount claimed" />
      <Stat
        label="Approved amount"
        value={<span title={money(totals.approvedAmount, currency)}>{compactMoney(totals.approvedAmount, currency)}</span>}
        hint={`${pct(totals.approvedAmount, totals.requestedAmount)} of requested`}
      />
      <Stat label="Avg. processing" value={formatHours(totals.avgProcessingHours)} hint="Submission to decision" />
      <Stat
        label="SLA risk"
        value={formatCount(deadlineCounts.overdue)}
        tone={deadlineCounts.overdue ? "danger" : undefined}
        hint={
          <>
            overdue · <span className={deadlineCounts.dueSoon ? "font-medium text-warning" : undefined}>{formatCount(deadlineCounts.dueSoon)} due in 48h</span>
          </>
        }
      />
    </div>
  );
}
