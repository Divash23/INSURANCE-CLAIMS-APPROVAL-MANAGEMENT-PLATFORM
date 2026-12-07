"use client";

import { useEffect, useState } from "react";
import { FilePlus, LayoutTemplate } from "lucide-react";
import type { InsuranceType } from "@shared/types";
import { Alert, Button, Checkbox, cn, Field, Input, Modal, Skeleton, Textarea } from "@/components/ui";
import { api, ApiError, errorText } from "@/lib/api";
import { titleCase } from "@/lib/format";
import { InsuranceTypeSelect } from "./form-settings";
import { type FormListRow, newSection } from "./model";

export function CreateFormModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [templates, setTemplates] = useState<FormListRow[] | null>(null);
  const [templateId, setTemplateId] = useState<string>("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [insuranceType, setInsuranceType] = useState<InsuranceType>("vehicle");
  const [isTemplate, setIsTemplate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setName("");
    setDescription("");
    setTemplateId("");
    setIsTemplate(false);
    setError("");
    setFieldErrors({});
    setTemplates(null);
    api
      .page<FormListRow>("/forms", { isTemplate: true, limit: 100, sortBy: "name", sortOrder: "asc" })
      .then((res) => setTemplates(res.data))
      .catch(() => setTemplates([]));
  }, [open]);

  const chooseTemplate = (id: string) => {
    setTemplateId(id);
    const t = templates?.find((x) => x._id === id);
    if (t) setInsuranceType(t.insuranceType);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFieldErrors({ name: "Enter a name (at least 2 characters)" });
      return;
    }
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const body = { name: name.trim(), description: description.trim(), insuranceType, isTemplate, ...(templateId ? { templateId } : { draftSchema: { sections: [newSection(0)] } }) };
      const form = await api.post<{ _id: string }>("/forms", body);
      onCreated(form._id);
    } catch (err) {
      if (err instanceof ApiError && err.errors && !Array.isArray(err.errors)) setFieldErrors(err.errors);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const option = (id: string, title: string, subtitle: string, icon: React.ReactNode) => (
    <label
      key={id || "blank"}
      className={cn("flex cursor-pointer items-start gap-3 rounded-md border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]", templateId === id ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-2")}
    >
      <input type="radio" name="start-from" className="sr-only" checked={templateId === id} onChange={() => chooseTemplate(id)} />
      <span className="mt-0.5 text-muted">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted">{subtitle}</span>
      </span>
    </label>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New claim form"
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="create-form" loading={busy}>
            Create & open builder
          </Button>
        </>
      }
    >
      <form id="create-form" onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Start from</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {option("", "Blank form", "Start with one empty section", <FilePlus className="h-4 w-4" />)}
            {templates === null ? (
              <div role="status" aria-busy="true" className="flex items-center gap-3 rounded-lg border border-border px-3 py-3">
                <span className="sr-only">Loading templates…</span>
                <Skeleton className="h-8 w-8 shrink-0 rounded-md" />
                <span className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-2.5 w-1/2" />
                </span>
              </div>
            ) : (
              templates.map((t) => option(t._id, t.name, `${titleCase(t.insuranceType)} template${t.description ? ` · ${t.description}` : ""}`, <LayoutTemplate className="h-4 w-4" />))
            )}
          </div>
          {templates?.length === 0 && <p className="mt-2 text-xs text-muted">No templates yet — tick “Save as reusable template” on a form to create one.</p>}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" required error={fieldErrors.name} htmlFor="new-form-name">
            <Input id="new-form-name" autoFocus value={name} invalid={Boolean(fieldErrors.name)} onChange={(e) => setName(e.target.value)} placeholder="Motor accident claim" />
          </Field>
          <Field label="Insurance type" htmlFor="new-form-type">
            <InsuranceTypeSelect id="new-form-type" value={insuranceType} onChange={setInsuranceType} />
          </Field>
        </div>
        <Field label="Description" error={fieldErrors.description} htmlFor="new-form-desc">
          <Textarea id="new-form-desc" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Checkbox label="Save as a reusable template" checked={isTemplate} onChange={setIsTemplate} />
      </form>
    </Modal>
  );
}
