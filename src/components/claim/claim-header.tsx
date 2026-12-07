"use client";

import Link from "next/link";
import { ArrowLeft, FileDown, GitBranch, FileText } from "lucide-react";
import { Badge, Card, cn, PriorityBadge, StatusBadge } from "@/components/ui";
import { date, money, titleCase } from "@/lib/format";
import type { ClaimDetail } from "./types";

/** Small badge with an accessible explanation (title on hover + focusable for keyboard users). */
function VersionBadge({ icon: Icon, label, explanation }: { icon: React.ComponentType<{ className?: string }>; label: string; explanation: string }) {
  return (
    <span tabIndex={0} aria-label={`${label}. ${explanation}`} className="group relative inline-flex rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
      <Badge tone="info">
        <Icon className="h-3 w-3" aria-hidden /> {label}
      </Badge>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-0 top-full z-20 mt-1.5 hidden w-64 rounded-md border border-border bg-surface px-3 py-2 text-xs font-normal text-text shadow-lg group-hover:block group-focus-visible:block"
      >
        {explanation}
      </span>
    </span>
  );
}

function Amount({ label, value, tone }: { label: string; value: string; tone?: "success" | "muted" }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className={cn("tabular mt-1 truncate text-lg font-semibold", tone === "success" && "text-success", tone === "muted" && "text-muted")}>{value}</dd>
    </div>
  );
}

export function ClaimHeader({ detail, backHref, actions }: { detail: ClaimDetail; backHref: string; actions?: React.ReactNode }) {
  const { claim, form, workflow } = detail;
  const formVersion = form?.version ?? claim.formVersion;
  const workflowVersion = workflow?.version ?? claim.workflowVersion;

  return (
    <div className="mb-6">
      <Link href={backHref} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to claims
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{claim.claimNumber}</h1>
            <StatusBadge status={claim.status} />
            <PriorityBadge priority={claim.priority} />
          </div>
          {claim.title && <p className="mt-1 text-sm text-text/90">{claim.title}</p>}
          <p className="mt-1 text-sm text-muted">
            {claim.product?.name ?? "Unknown product"}
            {claim.product?.type && ` · ${titleCase(claim.product.type)}`} · Policy {claim.policyNumber} · {claim.customerName}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <VersionBadge icon={FileText} label={`Form v${formVersion}`} explanation={`This claim is pinned to version ${formVersion} of the claim form. Later edits to the form do not change how it is validated or displayed.`} />
            {workflowVersion !== null && workflowVersion !== undefined && (
              <VersionBadge icon={GitBranch} label={`Workflow v${workflowVersion}`} explanation={`This claim is routed by version ${workflowVersion} of the approval workflow. Publishing a new workflow version only affects claims submitted afterwards.`} />
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          {claim.status !== "draft" && (
            <a
              href={`/api/claims/${claim._id}/export.pdf`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-2"
            >
              <FileDown className="h-4 w-4" aria-hidden /> Export PDF
            </a>
          )}
        </div>
      </div>

      <Card className="mt-4 p-4">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Amount label="Requested" value={money(claim.amountRequested, claim.currency)} />
          <Amount label="Approved" value={claim.amountApproved === null ? "—" : money(claim.amountApproved, claim.currency)} tone={claim.amountApproved === null ? "muted" : "success"} />
          <Amount label="Max payable" value={claim.maxPayable === null ? "—" : money(claim.maxPayable, claim.currency)} tone={claim.maxPayable === null ? "muted" : undefined} />
          <Amount label={claim.submittedAt ? "Submitted" : "Created"} value={date(claim.submittedAt ?? claim.createdAt)} />
        </dl>
        {claim.decisionReason && ["approved", "rejected", "withdrawn"].includes(claim.status) && (
          <p className="mt-3 border-t border-border pt-3 text-sm">
            <span className="font-medium">Decision: </span>
            <span className="text-text/90">{claim.decisionReason}</span>
            {claim.decidedAt && <span className="text-muted"> · {date(claim.decidedAt)}</span>}
          </p>
        )}
      </Card>
    </div>
  );
}
