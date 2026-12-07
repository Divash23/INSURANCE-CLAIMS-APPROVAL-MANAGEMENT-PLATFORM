"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Rocket, Save } from "lucide-react";
import { analyzeFormSchema, type SchemaIssue } from "@shared/form-engine";
import type { FormSchema } from "@shared/types";
import { Alert, Badge, Button, EmptyState, LoadingBlock, Tabs } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, ApiError, errorText } from "@/lib/api";
import { titleCase } from "@/lib/format";
import { BuildWorkspace } from "./build-workspace";
import type { BuilderMeta, FormRecord, Selection } from "./model";
import { PreviewPanel } from "./preview-panel";
import { PublishModal } from "./publish-modal";
import { useUnsavedWarning } from "./use-unsaved-warning";
import { VersionsPanel } from "./versions-panel";

type Tab = "build" | "preview" | "versions";

function snapshot(draft: FormSchema, meta: BuilderMeta): string {
  return JSON.stringify({ draft, meta });
}

function safeAnalyze(schema: FormSchema): SchemaIssue[] {
  try {
    return analyzeFormSchema(schema);
  } catch (err) {
    return [{ path: "sections", message: `Form could not be analyzed: ${err instanceof Error ? err.message : "unknown error"}` }];
  }
}

export function FormBuilder({ formId }: { formId: string }) {
  const toast = useToast();
  const [form, setForm] = useState<FormRecord | null>(null);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState<FormSchema>({ sections: [] });
  const [meta, setMeta] = useState<BuilderMeta>({ name: "", description: "", insuranceType: "other" });
  const [saved, setSaved] = useState("");
  const [selection, setSelection] = useState<Selection>(null);
  const [autoKeyIds, setAutoKeyIds] = useState<Set<string>>(() => new Set());
  const [tab, setTab] = useState<Tab>("build");
  const [saving, setSaving] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<{ message: string; errors: string[] }>({ message: "", errors: [] });
  const [versionsKey, setVersionsKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const record = await api.get<FormRecord>(`/forms/${formId}`);
      const m: BuilderMeta = { name: record.name, description: record.description ?? "", insuranceType: record.insuranceType };
      setForm(record);
      setDraft(record.draftSchema);
      setMeta(m);
      setSaved(snapshot(record.draftSchema, m));
    } catch (err) {
      setLoadError(errorText(err));
    }
  }, [formId]);

  useEffect(() => {
    void load();
  }, [load]);

  const issues = useMemo(() => safeAnalyze(draft), [draft]);
  const dirty = Boolean(form) && snapshot(draft, meta) !== saved;
  useUnsavedWarning(dirty);

  const update = useCallback((fn: (s: FormSchema) => FormSchema) => setDraft((prev) => fn(prev)), []);
  const setAutoKey = useCallback((id: string, auto: boolean) => {
    setAutoKeyIds((prev) => {
      const next = new Set(prev);
      if (auto) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const save = useCallback(async (): Promise<boolean> => {
    if (meta.name.trim().length < 2) {
      toast("Give the form a name (at least 2 characters) before saving", "error");
      setSelection(null);
      setTab("build");
      return false;
    }
    setSaving(true);
    try {
      const record = await api.patch<FormRecord>(`/forms/${formId}`, { draftSchema: draft, name: meta.name.trim(), description: meta.description.trim(), insuranceType: meta.insuranceType });
      setForm(record);
      setSaved(snapshot(draft, meta));
      toast("Draft saved", "success");
      return true;
    } catch (err) {
      const fieldErrors = err instanceof ApiError && err.errors && !Array.isArray(err.errors) ? Object.values(err.errors).slice(0, 3).join("; ") : "";
      toast(fieldErrors ? `${errorText(err)}: ${fieldErrors}` : errorText(err), "error");
      return false;
    } finally {
      setSaving(false);
    }
  }, [draft, meta, formId, toast]);

  // Cmd/Ctrl+S saves the draft.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (dirty && !saving) void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dirty, saving, save]);

  const publish = async (changelog: string) => {
    setPublishing(true);
    setPublishError({ message: "", errors: [] });
    try {
      if (dirty && !(await save())) return;
      const version = await api.post<{ version: number }>(`/forms/${formId}/publish`, { changelog });
      setForm((f) => (f ? { ...f, latestVersion: version.version, hasUnpublishedChanges: false } : f));
      setVersionsKey((k) => k + 1);
      setPublishOpen(false);
      toast(`Version ${version.version} published`, "success");
    } catch (err) {
      setPublishError({
        message: err instanceof ApiError ? err.message : errorText(err),
        errors: err instanceof ApiError && Array.isArray(err.errors) ? err.errors : err instanceof ApiError && err.errors ? Object.values(err.errors) : [],
      });
    } finally {
      setPublishing(false);
    }
  };

  if (loadError) {
    return (
      <EmptyState
        title="Could not open this form"
        description={loadError}
        action={
          <Link href="/forms" className="text-sm text-primary hover:underline">
            Back to forms
          </Link>
        }
      />
    );
  }
  if (!form) return <LoadingBlock label="Loading form…" variant="builder" />;

  const unpublished = dirty || form.hasUnpublishedChanges;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/forms" className="mb-1 inline-flex items-center gap-1 text-xs text-muted hover:text-text">
            <ArrowLeft className="h-3.5 w-3.5" /> Forms
          </Link>
          <h1 className="truncate text-xl font-semibold tracking-tight">{meta.name || "Untitled form"}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge>{titleCase(meta.insuranceType)}</Badge>
            {form.isTemplate && <Badge tone="violet">Template</Badge>}
            {form.latestVersion > 0 ? <Badge tone="primary">v{form.latestVersion} published</Badge> : <Badge tone="neutral">Never published</Badge>}
            {unpublished && form.latestVersion > 0 && <Badge tone="warning">Unpublished changes</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted" role="status" aria-live="polite">
            {saving ? "Saving…" : dirty ? <span className="font-medium text-warning">Unsaved changes</span> : "All changes saved"}
          </span>
          <Button variant="secondary" onClick={() => void save()} disabled={!dirty} loading={saving} title="Save draft (Ctrl/⌘+S)">
            {!saving && <Save className="h-4 w-4" />} Save draft
          </Button>
          <Button
            onClick={() => {
              setPublishError({ message: "", errors: [] });
              setPublishOpen(true);
            }}
            disabled={issues.length > 0 || (!unpublished && form.latestVersion > 0)}
            title={issues.length ? "Fix the issues listed in the builder before publishing" : !unpublished && form.latestVersion > 0 ? `No changes since v${form.latestVersion}` : undefined}
          >
            <Rocket className="h-4 w-4" /> Publish
          </Button>
        </div>
      </div>

      <div className="mb-4">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            {
              value: "build",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  Build {issues.length > 0 && <Badge tone="danger">{issues.length}</Badge>}
                </span>
              ),
            },
            { value: "preview", label: "Preview" },
            { value: "versions", label: form.latestVersion ? `Versions (${form.latestVersion})` : "Versions" },
          ]}
        />
      </div>

      {tab === "build" && (
        <BuildWorkspace
          draft={draft}
          update={update}
          meta={meta}
          onMetaChange={(patch) => setMeta((m) => ({ ...m, ...patch }))}
          issues={issues}
          selection={selection}
          onSelect={setSelection}
          autoKeyIds={autoKeyIds}
          setAutoKey={setAutoKey}
        />
      )}
      {tab === "preview" &&
        (draft.sections.length ? (
          <>
            {issues.length > 0 && (
              <div className="mb-3">
                <Alert tone="warning">The draft has {issues.length} issue(s); the preview may not behave as expected until they are fixed.</Alert>
              </div>
            )}
            <PreviewPanel schema={draft} />
          </>
        ) : (
          <EmptyState title="Nothing to preview yet" description="Add a section and some fields in the Build tab." />
        ))}
      {tab === "versions" && <VersionsPanel formId={formId} reloadKey={versionsKey} />}

      <PublishModal
        open={publishOpen}
        nextVersion={form.latestVersion + 1}
        dirty={dirty}
        busy={publishing}
        serverErrors={publishError.errors}
        serverMessage={publishError.message}
        onClose={() => setPublishOpen(false)}
        onPublish={(changelog) => void publish(changelog)}
      />
    </div>
  );
}
