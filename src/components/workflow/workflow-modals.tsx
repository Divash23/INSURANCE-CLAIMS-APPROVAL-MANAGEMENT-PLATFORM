"use client";

import { useEffect, useId, useState } from "react";
import { Alert, Button, Field, Input, Modal, Textarea } from "@/components/ui";
import { ApiError, api, errorText } from "@/lib/api";
import { defaultDefinition, type WorkflowDetail } from "./types";

export function NewWorkflowModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (wf: WorkflowDetail) => void }) {
  const id = useId();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setDescription("");
      setError(null);
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Name must be at least 2 characters");
    setSaving(true);
    setError(null);
    try {
      onCreated(await api.post<WorkflowDetail>("/workflows", { name: name.trim(), description: description.trim(), draftDefinition: defaultDefinition() }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New workflow"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>
            Create workflow
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Name" required htmlFor={`${id}-name`}>
          <Input id={`${id}-name`} autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Motor claims — standard" />
        </Field>
        <Field label="Description" htmlFor={`${id}-desc`}>
          <Textarea id={`${id}-desc`} value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <p className="text-xs text-muted">Starts with two stages — an initial review by a claims officer, then approval by a reviewer. You can change everything in the builder.</p>
      </form>
    </Modal>
  );
}

/** Publishes the draft. Shows the server's 422 validation list if publishing is blocked. */
export function PublishModal({
  open,
  onClose,
  workflowId,
  nextVersion,
  beforePublish,
  onPublished,
}: {
  open: boolean;
  onClose: () => void;
  workflowId: string;
  nextVersion: number;
  /** Saves unsaved changes first; returns false to abort. */
  beforePublish: () => Promise<boolean>;
  onPublished: (version: number) => void;
}) {
  const id = useId();
  const [changelog, setChangelog] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; list: string[] } | null>(null);

  useEffect(() => {
    if (open) {
      setChangelog("");
      setError(null);
    }
  }, [open]);

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!(await beforePublish())) return;
      const version = await api.post<{ version: number }>(`/workflows/${workflowId}/publish`, { changelog: changelog.trim() });
      onPublished(version.version);
    } catch (err) {
      if (err instanceof ApiError) {
        const list = Array.isArray(err.errors) ? err.errors : err.errors ? Object.values(err.errors) : [];
        setError({ message: err.message, list });
      } else setError({ message: errorText(err), list: [] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Publish version ${nextVersion}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={publish} loading={busy}>
            Publish v{nextVersion}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <Alert tone="danger" title={error.message}>
            {error.list.length > 0 && (
              <ul className="list-disc pl-4">
                {error.list.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}
        <Field label="Changelog" htmlFor={`${id}-log`} hint="What changed? Shown in the version history.">
          <Textarea id={`${id}-log`} value={changelog} maxLength={500} onChange={(e) => setChangelog(e.target.value)} placeholder="e.g. Added senior approval for claims above ₹2,00,000" />
        </Field>
        <p className="text-xs text-muted">New claims will use v{nextVersion}. Claims already in progress keep the version they started on.</p>
      </div>
    </Modal>
  );
}
