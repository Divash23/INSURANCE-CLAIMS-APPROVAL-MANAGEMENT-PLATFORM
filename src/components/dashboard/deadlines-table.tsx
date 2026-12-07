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
              <Th>Customer</Th>
              <Th>Product</Th>
              <Th>Stage</Th>
              <Th>Assignee</Th>
              <Th className="text-right">Amount</Th>
              <Th>Due</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const due = row.currentStage?.dueAt;
              const overdue = due ? new Date(due).getTime() < Date.now() : false;
              return (
                <tr key={row._id} className="hover:bg-surface-2/60">
                  <Td className="whitespace-nowrap font-medium">
                    {linkable ? (
                      <Link href={`/claims/${row._id}`} className="text-primary hover:underline">
                        {row.claimNumber}
                      </Link>
                    ) : (
                      row.claimNumber
                    )}
                    <span className="ml-2 inline-block align-middle">
                      <PriorityBadge priority={row.priority} />
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap">{row.customerName}</Td>
                  <Td className="whitespace-nowrap text-muted">{row.product?.name ?? "—"}</Td>
                  <Td className="whitespace-nowrap">{row.currentStage?.name ?? "—"}</Td>
                  <Td className="whitespace-nowrap text-muted">{row.currentStage ? ROLE_LABELS[row.currentStage.assigneeRole] : "—"}</Td>
                  <Td className="tabular whitespace-nowrap text-right">{money(row.amountRequested, row.currency)}</Td>
                  <Td className="whitespace-nowrap">
                    <span className="flex items-center gap-2">
                      <time dateTime={due} title={dateTime(due)} className={cn("tabular font-medium", overdue ? "text-danger" : "text-warning")}>
                        {overdue ? `Overdue by ${relative(due).replace(" ago", "")}` : `Due ${relative(due)}`}
                      </time>
                      {row.currentStage?.escalated && (
                        <Badge tone="danger">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> Escalated
                        </Badge>
                      )}
                    </span>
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
