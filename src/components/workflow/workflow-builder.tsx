"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { CheckCircle2, Rocket, Save } from "lucide-react";
import type { WorkflowDefinition, WorkflowStage } from "@shared/types";
import { analyzeWorkflow } from "@shared/workflow-engine";
import { contextFields } from "@/components/condition-editor";
import { useResource } from "@/components/admin/use-resource";
import { useFormFields } from "@/components/products/use-form-fields";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, PageHeader, Select, Tabs, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";
import { StageList } from "./stage-list";
import { StageProperties } from "./stage-properties";
import { issuesByStage, newStage, type SimulationResult, type WorkflowDetail } from "./types";
import { VersionHistory } from "./version-history";
import { WorkflowCanvas, type StageSimStatus } from "./workflow-canvas";
import { PublishModal } from "./workflow-modals";
import { WorkflowSimulator } from "./workflow-simulator";

type PanelTab = "stage" | "simulate" | "versions";

interface FormOption {
  _id: string;
  name: string;
  latestVersion: number;
}

function simulationMap(result: SimulationResult | null): Map<string, StageSimStatus> | undefined {
  if (!result) return undefined;
  const map = new Map<string, StageSimStatus>();
  for (const r of result.route) map.set(r.key, r.applies ? "applies" : "skipped");
  const first = result.firstStage;
  if (first.kind === "stage") map.set(first.stage.key, "first");
  if (first.kind === "auto_rejected") map.set(first.stage.key, "auto_rejected");
  return map;
}

export function WorkflowBuilder({ workflow, onSaved }: { workflow: WorkflowDetail; onSaved: (wf: WorkflowDetail) => void }) {
  const id = useId();
  const toast = useToast();
  const [name, setName] = useState(workflow.name);
  const [description, setDescription] = useState(workflow.description ?? "");
  const [draft, setDraft] = useState<WorkflowDefinition>(workflow.draftDefinition);
  const [selected, setSelected] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [latestVersion, setLatestVersion] = useState(workflow.latestVersion);
  const [hasUnpublished, setHasUnpublished] = useState(workflow.hasUnpublishedChanges);
  const [versionsKey, setVersionsKey] = useState(0);
  const [tab, setTab] = useState<PanelTab>("stage");
  const [simulation, setSimulation] = useState<Map<string, StageSimStatus> | undefined>();
  const [formId, setFormId] = useState("");

  // Answer fields for conditions come from a form the admin picks (workflows aren't tied to one form).
  const forms = useResource("forms", () => api.get<{ forms: FormOption[] }>("/products/options"));
  const { fields: formFields } = useFormFields(formId || null);
  const fields = useMemo(() => contextFields(formFields), [formFields]);

  const issues = useMemo(() => analyzeWorkflow(draft), [draft]);
  const byStage = useMemo(() => issuesByStage(issues), [issues]);
  const issueCounts = useMemo(() => new Map([...byStage].map(([k, v]) => [k, v.length])), [byStage]);
  const globalIssues = byStage.get(-1) ?? [];

  // Warn before leaving with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const updateStages = (stages: WorkflowStage[]) => {
    setDraft({ stages });
    setDirty(true);
    setSimulation(undefined);
  };
  const stages = draft.stages;
  const current = stages[Math.min(selected, stages.length - 1)];

  const select = (index: number) => {
    setSelected(index);
    setTab("stage");
  };

  const addStage = () => {
    updateStages([...stages, newStage(stages)]);
    select(stages.length);
  };
  const moveStage = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= stages.length) return;
    const next = [...stages];
    [next[index], next[target]] = [next[target], next[index]];
    updateStages(next);
    if (selected === index) setSelected(target);
    else if (selected === target) setSelected(index);
  };
  const deleteStage = (index: number) => {
    if (stages.length <= 1) return;
    updateStages(stages.filter((_, i) => i !== index));
    setSelected((s) => Math.max(0, s > index || s === stages.length - 1 ? s - 1 : s));
  };

  const save = async (): Promise<boolean> => {
    if (name.trim().length < 2) {
      toast("Workflow name must be at least 2 characters", "error");
      return false;
    }
    setSaving(true);
    try {
      const saved = await api.patch<WorkflowDetail>(`/workflows/${workflow._id}`, { name: name.trim(), description: description.trim(), draftDefinition: draft });
      setDirty(false);
      setHasUnpublished(saved.hasUnpublishedChanges);
      onSaved(saved);
      toast("Draft saved");
      return true;
    } catch (err) {
      toast(errorText(err), "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const markDirty = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={name || "Untitled workflow"}
        description={
          <span className="flex flex-wrap items-center gap-1.5">
            {latestVersion ? <Badge tone="success">Published v{latestVersion}</Badge> : <Badge>Never published</Badge>}
            {(dirty || hasUnpublished) && <Badge tone="warning">{dirty ? "Unsaved changes" : "Draft differs from published"}</Badge>}
            {issues.length === 0 ? (
              <Badge tone="success">
                <CheckCircle2 className="h-3 w-3" /> Ready to publish
              </Badge>
            ) : (
              <Badge tone="danger">
                {issues.length} issue{issues.length === 1 ? "" : "s"}
              </Badge>
            )}
          </span>
        }
        actions={
          <>
            <Button variant="secondary" onClick={save} loading={saving} disabled={!dirty}>
              <Save className="h-4 w-4" /> Save draft
            </Button>
            <Button onClick={() => setPublishing(true)} disabled={issues.length > 0} title={issues.length ? "Fix the issues listed below first" : undefined}>
              <Rocket className="h-4 w-4" /> Publish
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        <CardHeader
          title="Route"
          description="Click a stage to edit it. Blue edges are conditional; dashed red edges lead to rejection."
          actions={
            simulation ? (
              <Button size="sm" variant="ghost" onClick={() => setSimulation(undefined)}>
                Clear simulation
              </Button>
            ) : undefined
          }
        />
        <WorkflowCanvas definition={draft} selected={selected} onSelect={select} issueCounts={issueCounts} simulation={simulation} />
      </Card>

      {globalIssues.length > 0 && (
        <Alert tone="danger" title="Workflow issues">
          <ul className="list-disc pl-4">
            {globalIssues.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <StageList stages={stages} selected={selected} issueCounts={issueCounts} onSelect={select} onAdd={addStage} onMove={moveStage} onDelete={deleteStage} />
          <Card>
            <CardHeader title="Details" />
            <div className="space-y-3 p-4">
              <Field label="Name" required htmlFor={`${id}-name`}>
                <Input id={`${id}-name`} value={name} maxLength={120} onChange={(e) => markDirty(setName)(e.target.value)} />
              </Field>
              <Field label="Description" htmlFor={`${id}-desc`}>
                <Textarea id={`${id}-desc`} value={description} maxLength={500} onChange={(e) => markDirty(setDescription)(e.target.value)} />
              </Field>
              <Field label="Form answers for conditions" htmlFor={`${id}-form`} hint="Pick a form to use its fields (data.*) in entry and auto-reject conditions.">
                <Select id={`${id}-form`} value={formId} onChange={(e) => setFormId(e.target.value)}>
                  <option value="">None — amount, type and flags only</option>
                  {forms.data?.forms.map((f) => (
                    <option key={f._id} value={f._id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Tabs<PanelTab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "stage", label: "Stage properties" },
              { value: "simulate", label: "Simulator" },
              { value: "versions", label: "Versions" },
            ]}
          />
          {tab === "stage" && current && (
            <StageProperties
              stage={current}
              index={Math.min(selected, stages.length - 1)}
              issues={byStage.get(Math.min(selected, stages.length - 1)) ?? []}
              fields={fields}
              onChange={(stage) => updateStages(stages.map((s, i) => (i === Math.min(selected, stages.length - 1) ? stage : s)))}
            />
          )}
          {/* Kept mounted so inputs survive switching tabs. */}
          <div hidden={tab !== "simulate"}>
            <WorkflowSimulator
              workflowId={workflow._id}
              dirty={dirty}
              hasPublished={latestVersion > 0}
              fieldKeys={formFields.map((f) => f.value)}
              onResult={(result) => setSimulation(simulationMap(result))}
            />
          </div>
          {tab === "versions" && <VersionHistory workflowId={workflow._id} refreshKey={versionsKey} />}
        </div>
      </div>

      <PublishModal
        open={publishing}
        onClose={() => setPublishing(false)}
        workflowId={workflow._id}
        nextVersion={latestVersion + 1}
        beforePublish={async () => (dirty ? save() : true)}
        onPublished={(version) => {
          setPublishing(false);
          setLatestVersion(version);
          setHasUnpublished(false);
          setVersionsKey((k) => k + 1);
          toast(`Version ${version} published`);
        }}
      />
    </div>
  );
}
