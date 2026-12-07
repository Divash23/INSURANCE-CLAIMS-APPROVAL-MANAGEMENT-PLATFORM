"use client";

import { useId } from "react";
import { STAFF_ROLES, type StaffRole, type WorkflowStage } from "@shared/types";
import { ConditionEditor, type ConditionFieldOption } from "@/components/condition-editor";
import { Alert, Button, Card, CardHeader, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { ROLE_SHORT, toSnakeCase } from "./types";

export function StageProperties({
  stage,
  index,
  issues,
  fields,
  onChange,
}: {
  stage: WorkflowStage;
  index: number;
  issues: string[];
  fields: ConditionFieldOption[];
  onChange: (stage: WorkflowStage) => void;
}) {
  const id = useId();
  const set = <K extends keyof WorkflowStage>(key: K, value: WorkflowStage[K]) => onChange({ ...stage, [key]: value });
  const isFirst = index === 0;
  const keyInvalid = !/^[a-z][a-z0-9_]*$/.test(stage.key);

  return (
    <Card>
      <CardHeader title={`Stage ${index + 1} properties`} description="Changes update the diagram instantly. Save the draft to keep them." />
      <div className="space-y-4 p-4">
        {issues.length > 0 && (
          <Alert tone="danger" title="Fix before publishing">
            <ul className="list-disc pl-4">
              {issues.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </Alert>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" required htmlFor={`${id}-name`}>
            <Input
              id={`${id}-name`}
              value={stage.name}
              maxLength={120}
              onChange={(e) => {
                const name = e.target.value;
                // Keep the key in sync while it still mirrors the name.
                const syncKey = stage.key === toSnakeCase(stage.name) || stage.key === "";
                onChange({ ...stage, name, key: syncKey ? toSnakeCase(name) : stage.key });
              }}
            />
          </Field>
          <Field label="Key" required htmlFor={`${id}-key`} hint="snake_case, unique; stored on claims" error={keyInvalid ? "Use snake_case (a-z, 0-9, _), starting with a letter" : undefined}>
            <Input id={`${id}-key`} value={stage.key} invalid={keyInvalid} maxLength={64} className="font-mono" onChange={(e) => set("key", e.target.value)} />
          </Field>
          <Field label="Stage type" htmlFor={`${id}-type`} hint={stage.type === "review" ? "Verifies the claim and forwards it" : "Makes the approve / reject decision"}>
            <Select id={`${id}-type`} value={stage.type} onChange={(e) => set("type", e.target.value as WorkflowStage["type"])}>
              <option value="review">Review</option>
              <option value="approval">Approval</option>
            </Select>
          </Field>
          <Field label="Assignee role" htmlFor={`${id}-role`}>
            <Select id={`${id}-role`} value={stage.assigneeRole} onChange={(e) => set("assigneeRole", e.target.value as StaffRole)}>
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_SHORT[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Approvals required"
            htmlFor={`${id}-approvals`}
            hint={stage.requiredApprovals > 1 ? `Parallel approval: ${stage.requiredApprovals} different users with this role must each approve before the claim moves on.` : "Set above 1 for parallel approval by multiple users."}
          >
            <Input
              id={`${id}-approvals`}
              type="number"
              min={1}
              max={5}
              value={stage.requiredApprovals}
              onChange={(e) => set("requiredApprovals", Math.min(5, Math.max(1, Math.round(Number(e.target.value) || 1))))}
            />
          </Field>
          <Field label="SLA (hours)" htmlFor={`${id}-sla`} hint="Due date for this stage; breaches trigger escalation">
            <Input id={`${id}-sla`} type="number" min={1} max={1440} value={stage.slaHours} onChange={(e) => set("slaHours", Math.max(0, Number(e.target.value) || 0))} />
          </Field>
          <Field label="Escalate to" htmlFor={`${id}-esc`} hint="Who is notified when the SLA is breached">
            <Select id={`${id}-esc`} value={stage.escalateToRole ?? ""} onChange={(e) => set("escalateToRole", (e.target.value || undefined) as StaffRole | undefined)}>
              <option value="">No escalation</option>
              {STAFF_ROLES.filter((r) => r !== stage.assigneeRole).map((r) => (
                <option key={r} value={r}>
                  {ROLE_SHORT[r]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="space-y-2">
          <Checkbox label="Require verified documents before approving" checked={Boolean(stage.requireVerifiedDocuments)} onChange={(v) => set("requireVerifiedDocuments", v)} />
          <Checkbox label="Allow requesting more information from the claimant" checked={stage.allowRequestInfo} onChange={(v) => set("allowRequestInfo", v)} />
        </div>

        <section aria-labelledby={`${id}-entry`} className="space-y-2">
          <div>
            <h4 id={`${id}-entry`} className="text-sm font-medium">
              Entry condition
            </h4>
            <p className="text-xs text-muted">{isFirst ? "The first stage always applies so no claim can skip review." : "The stage is entered only when this matches; otherwise the claim skips to the next stage."}</p>
          </div>
          {isFirst ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted">
              <span>Always applies</span>
              {stage.entryCondition?.conditions.length ? (
                <Button type="button" size="sm" variant="secondary" onClick={() => set("entryCondition", undefined)}>
                  Remove leftover condition
                </Button>
              ) : null}
            </div>
          ) : (
            <ConditionEditor value={stage.entryCondition} onChange={(v) => set("entryCondition", v)} fields={fields} emptyLabel="No condition — every claim enters this stage" />
          )}
        </section>

        <section aria-labelledby={`${id}-reject`} className="space-y-2">
          <div>
            <h4 id={`${id}-reject`} className="text-sm font-medium">
              Auto-reject rule
            </h4>
            <p className="text-xs text-muted">Evaluated when a claim enters this stage. If it matches, the claim is rejected automatically with the reason below.</p>
          </div>
          <ConditionEditor value={stage.autoRejectWhen} onChange={(v) => set("autoRejectWhen", v)} fields={fields} emptyLabel="No auto-reject rule" />
          {stage.autoRejectWhen?.conditions.length ? (
            <Field label="Rejection reason" htmlFor={`${id}-reason`} hint="Shown to the claimant">
              <Textarea id={`${id}-reason`} maxLength={300} value={stage.autoRejectReason ?? ""} onChange={(e) => set("autoRejectReason", e.target.value || undefined)} />
            </Field>
          ) : null}
        </section>
      </div>
    </Card>
  );
}
