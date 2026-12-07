"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil } from "lucide-react";
import { Badge, cn, PriorityBadge, StatusBadge, Table, Td } from "@/components/ui";
import { date, dateTime, money, relative, ROLE_LABELS, titleCase } from "@/lib/format";
import type { ClaimListItem } from "./types";

export type SortField = "claimNumber" | "customerName" | "amountRequested" | "submittedAt" | "createdAt" | "currentStage.dueAt" | "status";
export interface SortState {
  sortBy: SortField;
  sortOrder: "asc" | "desc";
}

function SortHeader({ field, label, sort, onSort, align = "left" }: { field: SortField; label: string; sort: SortState; onSort: (field: SortField) => void; align?: "left" | "right" }) {
  const active = sort.sortBy === field;
  const Icon = !active ? ArrowUpDown : sort.sortOrder === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.sortOrder === "asc" ? "ascending" : "descending") : "none"}
      className={cn("whitespace-nowrap border-b border-border px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted", align === "right" && "text-right")}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={cn("inline-flex items-center gap-1 rounded uppercase tracking-[0.06em] hover:text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]", active && "text-text")}
      >
        {label}
        <Icon className={cn("h-3 w-3", !active && "opacity-40")} aria-hidden />
      </button>
    </th>
  );
}

function PlainHeader({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th scope="col" className={cn("whitespace-nowrap border-b border-border px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted", className)}>
      {children}
    </th>
  );
}

function StageCell({ claim }: { claim: ClaimListItem }) {
  const stage = claim.currentStage;
  if (!stage || !["under_review", "pending_approval"].includes(claim.status)) return <span className="text-muted">—</span>;
  const overdue = new Date(stage.dueAt).getTime() < Date.now();
  return (
    <div className="min-w-36">
      <p className="font-medium">{stage.name}</p>
      <p className="text-xs text-muted">
        {ROLE_LABELS[stage.assigneeRole]}
        {stage.requiredApprovals > 1 && (
          <span className="tabular">
            {" "}
            · {stage.approvals.length}/{stage.requiredApprovals} approvals
          </span>
        )}
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs">
        <time dateTime={stage.dueAt} title={dateTime(stage.dueAt)} className={cn("tabular whitespace-nowrap", overdue ? "font-medium text-danger" : "text-muted")}>
          {overdue ? `Overdue by ${relative(stage.dueAt).replace(" ago", "")}` : `Due ${relative(stage.dueAt)}`}
        </time>
        {stage.escalated && <Badge tone="danger">Escalated</Badge>}
      </p>
    </div>
  );
}

export function ClaimsTable({ rows, sort, onSort, isCustomer }: { rows: ClaimListItem[]; sort: SortState; onSort: (field: SortField) => void; isCustomer: boolean }) {
  return (
    <Table>
      <thead>
        <tr>
          <SortHeader field="claimNumber" label="Claim #" sort={sort} onSort={onSort} />
          {!isCustomer && <SortHeader field="customerName" label="Customer" sort={sort} onSort={onSort} />}
          <PlainHeader className={isCustomer ? undefined : "hidden 2xl:table-cell"}>Product</PlainHeader>
          <SortHeader field="amountRequested" label="Amount" sort={sort} onSort={onSort} align="right" />
          <SortHeader field="status" label="Status" sort={sort} onSort={onSort} />
          {isCustomer ? <PlainHeader>Progress</PlainHeader> : <SortHeader field="currentStage.dueAt" label="Stage / due" sort={sort} onSort={onSort} />}
          {isCustomer ? <SortHeader field="createdAt" label="Created" sort={sort} onSort={onSort} /> : <SortHeader field="submittedAt" label="Submitted" sort={sort} onSort={onSort} />}
          {isCustomer && (
            <PlainHeader>
              <span className="sr-only">Actions</span>
            </PlainHeader>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => {
          const isDraft = c.status === "draft";
          const needsInfo = c.status === "info_requested";
          return (
            <tr key={c._id} className="hover:bg-surface-2/60">
              <Td className="whitespace-nowrap">
                <Link href={`/claims/${c._id}`} className="font-medium text-primary hover:underline">
                  {c.claimNumber}
                </Link>
                {c.title && <p className="max-w-48 truncate text-xs text-muted">{c.title}</p>}
                {!isCustomer && c.product?.type && <p className="text-xs text-muted 2xl:hidden">{titleCase(c.product.type)}</p>}
              </Td>
              {!isCustomer && (
                <Td className="whitespace-nowrap">
                  {c.customerName}
                  <p className="text-xs text-muted">{c.policyNumber}</p>
                </Td>
              )}
              <Td className={cn("whitespace-nowrap", !isCustomer && "hidden 2xl:table-cell")}>
                {c.product?.name ?? "—"}
                {c.product?.type && <p className="text-xs text-muted">{titleCase(c.product.type)}</p>}
              </Td>
              <Td className="tabular whitespace-nowrap text-right">
                {money(c.amountRequested, c.currency)}
                {c.amountApproved !== null && c.amountApproved !== undefined && <p className="text-xs text-success">{money(c.amountApproved, c.currency)} approved</p>}
              </Td>
              <Td>
                <div className="flex flex-wrap items-center gap-1">
                  <StatusBadge status={c.status} />
                  <PriorityBadge priority={c.priority} />
                </div>
              </Td>
              <Td>
                {isCustomer ? (
                  <span className="text-xs text-muted">
                    {isDraft ? "Not submitted yet" : needsInfo ? "Action needed — more information requested" : c.currentStage ? `At “${c.currentStage.name}”` : "—"}
                  </span>
                ) : (
                  <StageCell claim={c} />
                )}
              </Td>
              <Td className="tabular whitespace-nowrap text-muted">{date(isCustomer ? c.createdAt : c.submittedAt)}</Td>
              {isCustomer && (
                <Td className="whitespace-nowrap text-right">
                  {(isDraft || needsInfo) && (
                    <Link
                      href={`/claims/${c._id}/edit`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-xs font-medium hover:bg-surface-2"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> {isDraft ? "Continue" : "Respond"}
                      <span className="sr-only"> {c.claimNumber}</span>
                    </Link>
                  )}
                </Td>
              )}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
