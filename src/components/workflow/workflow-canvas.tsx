"use client";

import "@xyflow/react/dist/style.css";
import { useMemo } from "react";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { AlertTriangle, CheckCircle2, Clock, GitFork, Send, ShieldAlert, Users, XCircle } from "lucide-react";
import { describeGroup } from "@shared/conditions";
import type { WorkflowDefinition, WorkflowStage } from "@shared/types";
import { cn } from "@/components/ui";
import { ROLE_SHORT } from "./types";

export type StageSimStatus = "applies" | "skipped" | "auto_rejected" | "first";

interface StageNodeData extends Record<string, unknown> {
  stage: WorkflowStage;
  index: number;
  selected: boolean;
  issueCount: number;
  sim?: StageSimStatus;
}

interface TerminalNodeData extends Record<string, unknown> {
  kind: "submitted" | "approved" | "rejected";
}

type StageNode = Node<StageNodeData, "stage">;
type TerminalNode = Node<TerminalNodeData, "terminal">;

const NODE_WIDTH = 220;
const GAP_X = 90;

function truncate(text: string, max = 42): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function StageNodeView({ data }: NodeProps<StageNode>) {
  const { stage, index, selected, issueCount, sim } = data;
  const conditional = index > 0 && Boolean(stage.entryCondition?.conditions.length);
  return (
    <div
      className={cn(
        "rounded-lg border bg-surface px-3 py-2.5 text-left shadow-sm transition",
        selected ? "border-primary ring-2 ring-[var(--ring)]" : "border-border",
        sim === "skipped" && "opacity-45",
        sim === "applies" && "border-success",
        sim === "first" && "border-success ring-2 ring-success/30",
        sim === "auto_rejected" && "border-danger ring-2 ring-danger/30",
      )}
      style={{ width: NODE_WIDTH }}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-[var(--muted)]" />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted">
            {index + 1}. {stage.type === "approval" ? "Approval" : "Review"}
          </p>
          <p className="truncate text-sm font-semibold text-text" title={stage.name}>
            {stage.name || "Untitled stage"}
          </p>
        </div>
        {issueCount > 0 && (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-danger-soft px-1.5 py-0.5 text-[10px] font-medium text-danger" title={`${issueCount} issue(s)`}>
            <AlertTriangle className="h-3 w-3" /> {issueCount}
          </span>
        )}
      </div>
      <div className="mt-2 space-y-1 text-xs text-muted">
        <p className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 shrink-0" /> {ROLE_SHORT[stage.assigneeRole]}
          {stage.requiredApprovals > 1 && <span className="rounded bg-violet-soft px-1 text-[10px] font-medium text-violet">parallel ×{stage.requiredApprovals}</span>}
        </p>
        <p className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 shrink-0" /> SLA {stage.slaHours}h
          {stage.escalateToRole && <span className="truncate">→ esc. {ROLE_SHORT[stage.escalateToRole]}</span>}
        </p>
        {conditional && (
          <p className="flex items-center gap-1.5 text-info">
            <GitFork className="h-3.5 w-3.5 shrink-0" /> Conditional entry
          </p>
        )}
        {stage.autoRejectWhen?.conditions.length ? (
          <p className="flex items-center gap-1.5 text-danger">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" /> Auto-reject rule
          </p>
        ) : null}
      </div>
      {sim && (
        <p className={cn("mt-2 text-[10px] font-semibold uppercase tracking-wide", sim === "skipped" ? "text-muted" : sim === "auto_rejected" ? "text-danger" : "text-success")}>
          {sim === "skipped" ? "Skipped" : sim === "auto_rejected" ? "Auto-rejects here" : sim === "first" ? "Enters here first" : "Applies"}
        </p>
      )}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-[var(--muted)]" />
      <Handle id="reject" type="source" position={Position.Bottom} className="!h-2 !w-2 !border-0 !bg-[var(--danger)]" />
    </div>
  );
}

const TERMINAL_STYLES = {
  submitted: { label: "Submitted", icon: Send, cls: "border-primary/40 bg-primary-soft text-primary" },
  approved: { label: "Approved", icon: CheckCircle2, cls: "border-success/40 bg-success-soft text-success" },
  rejected: { label: "Rejected", icon: XCircle, cls: "border-danger/40 bg-danger-soft text-danger" },
} as const;

function TerminalNodeView({ data }: NodeProps<TerminalNode>) {
  const style = TERMINAL_STYLES[data.kind];
  const Icon = style.icon;
  return (
    <div className={cn("flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold", style.cls)}>
      {data.kind !== "submitted" && <Handle type="target" position={data.kind === "rejected" ? Position.Top : Position.Left} className="!h-2 !w-2 !border-0 !bg-[var(--muted)]" />}
      <Icon className="h-4 w-4" /> {style.label}
      {data.kind === "submitted" && <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-[var(--muted)]" />}
    </div>
  );
}

const nodeTypes = { stage: StageNodeView, terminal: TerminalNodeView };

const edgeLabelProps = {
  labelStyle: { fill: "var(--text)", fontSize: 11, fontWeight: 500 },
  labelBgStyle: { fill: "var(--surface)" },
  labelBgPadding: [6, 3] as [number, number],
  labelBgBorderRadius: 4,
};

function buildGraph(definition: WorkflowDefinition, selected: number, issueCounts: Map<number, number>, sim?: Map<string, StageSimStatus>) {
  const stages = definition.stages;
  const startX = 0;
  const stageX = (i: number) => 150 + i * (NODE_WIDTH + GAP_X);
  const approvedX = stageX(stages.length);
  const nodes: Array<StageNode | TerminalNode> = [
    { id: "submitted", type: "terminal", position: { x: startX, y: 50 }, data: { kind: "submitted" }, draggable: false, selectable: false },
    ...stages.map<StageNode>((stage, index) => ({
      id: `stage-${index}`,
      type: "stage",
      position: { x: stageX(index), y: 0 },
      data: { stage, index, selected: index === selected, issueCount: issueCounts.get(index) ?? 0, sim: sim?.get(stage.key) },
      draggable: false,
    })),
    { id: "approved", type: "terminal", position: { x: approvedX, y: 50 }, data: { kind: "approved" }, draggable: false, selectable: false },
    {
      id: "rejected",
      type: "terminal",
      position: { x: stages.length ? (stageX(0) + stageX(stages.length - 1)) / 2 + NODE_WIDTH / 2 - 55 : 150, y: 260 },
      data: { kind: "rejected" },
      draggable: false,
      selectable: false,
    },
  ];

  const muted = "var(--muted)";
  const edges: Edge[] = [];
  const ids = ["submitted", ...stages.map((_, i) => `stage-${i}`), "approved"];
  for (let i = 0; i < ids.length - 1; i++) {
    const target = stages[i]; // stage entered by this edge (undefined for → approved)
    const conditional = i > 0 && target?.entryCondition?.conditions.length;
    edges.push({
      id: `e-${ids[i]}-${ids[i + 1]}`,
      source: ids[i],
      target: ids[i + 1],
      type: "smoothstep",
      animated: Boolean(sim && target && sim.get(target.key) !== "skipped"),
      label: conditional ? `if ${truncate(describeGroup(target.entryCondition))}` : undefined,
      style: { stroke: conditional ? "var(--info)" : muted, strokeWidth: 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color: conditional ? "var(--info)" : muted },
      ...edgeLabelProps,
    });
  }
  stages.forEach((stage, i) => {
    const auto = stage.autoRejectWhen?.conditions.length;
    if (stage.type !== "approval" && !auto) return;
    edges.push({
      id: `r-${i}`,
      source: `stage-${i}`,
      sourceHandle: "reject",
      target: "rejected",
      type: "smoothstep",
      label: auto ? `auto: ${truncate(describeGroup(stage.autoRejectWhen), 30)}` : "reject",
      style: { stroke: "var(--danger)", strokeDasharray: "5 4", strokeWidth: 1.25, opacity: 0.75 },
      markerEnd: { type: MarkerType.ArrowClosed, color: "var(--danger)" },
      ...edgeLabelProps,
    });
  });
  return { nodes, edges };
}

/**
 * Read-only visual map of the workflow. Editing happens in the side panel;
 * clicking a stage node selects it there.
 */
export function WorkflowCanvas({
  definition,
  selected,
  onSelect,
  issueCounts,
  simulation,
}: {
  definition: WorkflowDefinition;
  selected: number;
  onSelect: (index: number) => void;
  issueCounts: Map<number, number>;
  simulation?: Map<string, StageSimStatus>;
}) {
  const { nodes, edges } = useMemo(() => buildGraph(definition, selected, issueCounts, simulation), [definition, selected, issueCounts, simulation]);
  // Re-fit whenever the number of stages changes.
  const fitKey = definition.stages.length;

  return (
    <div className="h-[340px] w-full sm:h-[400px]" aria-label="Workflow diagram">
      <ReactFlow
        key={fitKey}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.25}
        maxZoom={1.5}
        nodesConnectable={false}
        nodesDraggable={false}
        elementsSelectable
        zoomOnScroll={false}
        preventScrolling={false}
        panOnScroll={false}
        proOptions={{ hideAttribution: true }}
        colorMode="system"
        onNodeClick={(_, node) => {
          if (node.type === "stage") onSelect((node.data as StageNodeData).index);
        }}
      >
        <Background gap={20} size={1} color="var(--border)" bgColor="var(--surface)" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  );
}
