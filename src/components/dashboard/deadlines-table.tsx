"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Badge, Card, CardHeader, cn, EmptyState, PriorityBadge, Table, Td, Th } from "@/components/ui";
import { dateTime, money, relative, ROLE_LABELS } from "@/lib/format";
import type { DeadlineRow } from "./types";

/** Claims whose current stage is overdue or due within 48 hours (max 10, soonest first). */
export function DeadlinesTable({ rows, linkable }: { rows: DeadlineRow[]; linkable: boolean }) {
  return (
    <Card>
      <CardHeader
        title="Approaching deadline"
        description="Open stages that are overdue or due within 48 hours"
        actions={
          linkable ? (
            <Link href="/claims?overdue=true" className="text-xs font-medium text-primary hover:underline">
              View all overdue
            </Link>
          ) : undefined
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="All caught up" description="No claims are overdue or due in the next 48 hours." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Claim</Th>
              <Th>Current stage</Th>
              <Th className="text-right">Amount</Th>
              <Th className="text-right">Due</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const due = row.currentStage?.dueAt;
              const overdue = due ? new Date(due).getTime() < Date.now() : false;
              return (
                <tr key={row._id}>
                  <Td className="max-w-[16rem]">
                    <span className="flex items-center gap-2">
                      {linkable ? (
                        <Link href={`/claims/${row._id}`} className="whitespace-nowrap font-medium text-primary hover:underline">
                          {row.claimNumber}
                        </Link>
                      ) : (
                        <span className="whitespace-nowrap font-medium">{row.claimNumber}</span>
                      )}
                      <PriorityBadge priority={row.priority} />
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {row.customerName}
                      {row.product?.name ? ` · ${row.product.name}` : ""}
                    </span>
                  </Td>
                  <Td className="max-w-[14rem]">
                    <span className="block truncate">{row.currentStage?.name ?? "—"}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted">{row.currentStage ? ROLE_LABELS[row.currentStage.assigneeRole] : "—"}</span>
                  </Td>
                  <Td className="tabular whitespace-nowrap text-right">{money(row.amountRequested, row.currency)}</Td>
                  <Td className="text-right">
                    <time dateTime={due} title={dateTime(due)} className={cn("tabular block whitespace-nowrap font-medium", overdue ? "text-danger" : "text-warning")}>
                      {overdue ? `Overdue by ${relative(due).replace(" ago", "")}` : `Due ${relative(due)}`}
                    </time>
                    {row.currentStage?.escalated && (
                      <span className="mt-1 inline-flex">
                        <Badge tone="danger">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> Escalated
                        </Badge>
                      </span>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
