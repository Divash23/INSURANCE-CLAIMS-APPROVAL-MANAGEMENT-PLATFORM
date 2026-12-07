"use client";

import { AlertTriangle, Check, CircleDashed, Clock, CornerDownRight, MessageSquareMore, SkipForward, X } from "lucide-react";
import type { WorkflowStage } from "@shared/types";
import { Badge, Card, CardHeader, cn, EmptyState } from "@/components/ui";
import { dateTime, relative, ROLE_LABELS } from "@/lib/format";
import type { ClaimRecord, StageHistoryEntry, StageOutcome } from "./types";

type StepState = "done" | "current" | "rejected" | "skipped" | "upcoming" | "not_reached";

const OUTCOME_META: Record<StageOutcome, { label: string; tone: "success" | "danger" | "neutral" | "warning" | "info" | "violet" }> = {
  approved: { label: "Approved", tone: "success" },
  forwarded: { label: "Forwarded", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  auto_rejected: { label: "Auto-rejected", tone: "danger" },
  skipped: { label: "Skipped", tone: "neutral" },
  info_requested: { label: "Info requested", tone: "warning" },
  escalated: { label: "Escalated", tone: "danger" },
};

const OPEN_STAGE_STATUSES = ["under_review", "pending_approval", "info_requested"];

function stepState(index: number, history: StageHistoryEntry[], claim: ClaimRecord): StepState {
  const current = claim.currentStage;
  if (current && current.index === index && OPEN_STAGE_STATUSES.includes(claim.status)) return "current";
  const final = [...history].reverse().find((h) => h.outcome !== "info_requested" && h.outcome !== "escalated");
  if (final) {
    if (final.outcome === "approved" || final.outcome === "forwarded") return "done";
    if (final.outcome === "rejected" || final.outcome === "auto_rejected") return "rejected";
    if (final.outcome === "skipped") return "skipped";
  }
  const closed = ["approved", "rejected", "withdrawn"].includes(claim.status);
  return closed ? "not_reached" : "upcoming";
}

function StepIcon({ state }: { state: StepState }) {
  const base = "relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2";
  switch (state) {
    case "done":
      return (
        <span className={cn(base, "border-success bg-success text-on-solid")}>
          <Check className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
    case "rejected":
      return (
        <span className={cn(base, "border-danger bg-danger text-on-solid")}>
          <X className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
    case "current":
      return (
        <span className={cn(base, "border-primary bg-primary-soft text-primary")}>
          <Clock className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
    case "skipped":
      return (
        <span className={cn(base, "border-border bg-surface-2 text-muted")}>
          <SkipForward className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
    default:
      return (
        <span className={cn(base, "border-border bg-surface text-muted")}>
          <CircleDashed className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
  }
}

const STATE_LABEL: Record<StepState, string> = {
  done: "Completed",
  current: "In progress",
  rejected: "Rejected",
  skipped: "Skipped",
  upcoming: "Upcoming",
  not_reached: "Not reached",
};

function HistoryEvent({ entry }: { entry: StageHistoryEntry }) {
  const meta = OUTCOME_META[entry.outcome] ?? { label: entry.outcome, tone: "neutral" as const };
  return (
    <li className="flex gap-2 text-xs">
      <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5">
          <Badge tone={meta.tone}>{meta.label}</Badge>
          <span className="text-text">{entry.actorName ?? "System"}</span>
          {entry.exitedAt && <time className="text-muted" dateTime={entry.exitedAt}>{dateTime(entry.exitedAt)}</time>}
        </p>
        {entry.comment && <p className="mt-1 whitespace-pre-wrap break-words text-text/90">“{entry.comment}”</p>}
      </div>
    </li>
  );
}

function CurrentStageDetail({ claim }: { claim: ClaimRecord }) {
  const stage = claim.currentStage;
  if (!stage) return null;
  if (claim.status === "info_requested") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-warning">
        <MessageSquareMore className="h-3.5 w-3.5" aria-hidden /> Paused — waiting for the customer to respond
      </p>
    );
  }
  const overdue = new Date(stage.dueAt).getTime() < Date.now();
  return (
    <div className="mt-2 space-y-1.5 rounded-md border border-border bg-surface-2/50 p-2.5 text-xs">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-muted">Due</span>
        <time dateTime={stage.dueAt} title={dateTime(stage.dueAt)} className={cn("tabular font-medium", overdue ? "text-danger" : "text-text")}>
          {overdue ? `overdue by ${relative(stage.dueAt).replace(" ago", "")}` : relative(stage.dueAt)}
        </time>
        {stage.escalated && (
          <Badge tone="danger">
            <AlertTriangle className="h-3 w-3" aria-hidden /> Escalated
          </Badge>
        )}
      </p>
      <p>
        <span className="text-muted">Approvals </span>
        <span className="tabular font-medium">
          {stage.approvals.length} / {stage.requiredApprovals}
        </span>
        {stage.requiredApprovals > 1 && <span className="text-muted"> · parallel approval by distinct users</span>}
      </p>
      {stage.approvals.length > 0 && (
        <ul className="space-y-1">
          {stage.approvals.map((a) => (
            <li key={`${a.userId}-${a.at}`} className="flex gap-1.5">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
              <span>
                {a.name} <span className="text-muted">· {dateTime(a.at)}</span>
                {a.comment && <span className="block text-text/90">“{a.comment}”</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Pinned workflow stages as a vertical stepper, merged with the claim's stage history. */
export function WorkflowProgress({ stages, claim }: { stages: WorkflowStage[] | null; claim: ClaimRecord }) {
  if (!stages) {
    return (
      <Card>
        <CardHeader title="Workflow" />
        <EmptyState title={claim.status === "draft" ? "Not submitted yet" : "No workflow"} description={claim.status === "draft" ? "The approval route is chosen when the claim is submitted." : "This claim is not attached to a workflow version."} />
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader title="Workflow progress" description={`${stages.length} stage${stages.length === 1 ? "" : "s"}`} />
      <ol className="px-4 py-4">
        {stages.map((stage, i) => {
          const history = claim.stageHistory.filter((h) => h.index === i);
          const state = stepState(i, history, claim);
          const last = i === stages.length - 1;
          return (
            <li key={stage.key} className="relative flex gap-3 pb-5 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
              {!last && <span aria-hidden className={cn("absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5", state === "done" ? "bg-success" : "bg-border")} />}
              <StepIcon state={state} />
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn("text-sm font-medium", (state === "skipped" || state === "not_reached") && "text-muted")}>{stage.name}</span>
                  <span className="sr-only">— {STATE_LABEL[state]}</span>
                  {state === "current" && <Badge tone="primary">Current</Badge>}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {stage.type === "review" ? "Review" : "Approval"} · {ROLE_LABELS[stage.assigneeRole]}
                  {stage.requiredApprovals > 1 && ` · ${stage.requiredApprovals} approvers`} · SLA {stage.slaHours}h
                </p>
                {state === "current" && <CurrentStageDetail claim={claim} />}
                {history.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {history.map((h, j) => (
                      <HistoryEvent key={`${h.outcome}-${h.exitedAt ?? j}-${j}`} entry={h} />
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
