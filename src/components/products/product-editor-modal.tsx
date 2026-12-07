"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { INSURANCE_TYPES, type ConditionGroup, type InsuranceType } from "@shared/types";
import { ConditionEditor, type ConditionFieldOption } from "@/components/condition-editor";
import { Alert, Button, Checkbox, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { ApiError, api, errorText } from "@/lib/api";
import { titleCase } from "@/lib/format";
import { RequiredDocumentsEditor, SNAKE_CASE } from "./required-documents-editor";
import type { ProductOptions, ProductRow, RequiredDocument } from "./types";
import { useFormFields } from "./use-form-fields";

interface Draft {
  name: string;
  code: string;
  type: InsuranceType;
  description: string;
  coverageLimit: string;
  deductible: string;
  claimWindowDays: string;
  eligibilityRules: ConditionGroup | undefined;
  requiredDocuments: RequiredDocument[];
  formId: string;
  workflowId: string;
  isActive: boolean;
}

function toDraft(p: ProductRow | null): Draft {
  return {
    name: p?.name ?? "",
    code: p?.code ?? "",
    type: p?.type ?? "vehicle",
    description: p?.description ?? "",
    coverageLimit: p ? String(p.coverageLimit) : "",
    deductible: p ? String(p.deductible) : "0",
    claimWindowDays: p ? String(p.claimWindowDays) : "90",
    eligibilityRules: p?.eligibilityRules?.conditions.length ? p.eligibilityRules : undefined,
    requiredDocuments: p?.requiredDocuments.map((d) => ({ ...d, description: d.description ?? "" })) ?? [],
    formId: p?.formId?._id ?? "",
    workflowId: p?.workflowId?._id ?? "",
    isActive: p?.isActive ?? true,
  };
}

type Errors = Partial<Record<"name" | "code" | "coverageLimit" | "deductible" | "claimWindowDays", string>>;

function validate(d: Draft): Errors {
  const e: Errors = {};
  if (d.name.trim().length < 2) e.name = "At least 2 characters";
  if (!/^[A-Z0-9-]{2,20}$/.test(d.code.trim().toUpperCase())) e.code = "2–20 letters, numbers or dashes";
  if (d.coverageLimit === "" || Number(d.coverageLimit) < 0) e.coverageLimit = "Enter a coverage limit";
  if (Number(d.deductible) < 0 || d.deductible === "") e.deductible = "Must be 0 or more";
  const days = Number(d.claimWindowDays);
  if (!Number.isInteger(days) || days < 1 || days > 3650) e.claimWindowDays = "Whole days between 1 and 3650";
  return e;
}

const BASE_FIELDS: ConditionFieldOption[] = [
  { value: "amount", label: "Claim amount", kind: "number" },
  { value: "policy.daysActive", label: "Policy: days active", kind: "number" },
  { value: "policy.sumInsured", label: "Policy: sum insured", kind: "number" },
];

export function ProductEditorModal({
  open,
  product,
  options,
  onClose,
  onSaved,
}: {
  open: boolean;
  product: ProductRow | null;
  options: ProductOptions | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => toDraft(product));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(toDraft(product));
      setSubmitted(false);
      setError(null);
    }
  }, [open, product]);

  const { fields: formFields, loading: fieldsLoading } = useFormFields(open ? draft.formId : null);
  const eligibilityFields = useMemo(() => [...BASE_FIELDS, ...formFields.map((f) => ({ ...f, value: `data.${f.value}`, label: `Answer: ${f.label}` }))], [formFields]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const errors = submitted ? validate(draft) : {};
  const docsInvalid = draft.requiredDocuments.some((d, i, all) => !SNAKE_CASE.test(d.key) || !d.label.trim() || all.findIndex((x) => x.key === d.key) !== i);

  const save = async () => {
    setSubmitted(true);
    if (Object.keys(validate(draft)).length || docsInvalid) return;
    setSaving(true);
    setError(null);
    const body = {
      name: draft.name.trim(),
      code: draft.code.trim().toUpperCase(),
      type: draft.type,
      description: draft.description.trim(),
      coverageLimit: Number(draft.coverageLimit),
      deductible: Number(draft.deductible),
      claimWindowDays: Number(draft.claimWindowDays),
      eligibilityRules: draft.eligibilityRules ?? null,
      requiredDocuments: draft.requiredDocuments.map((d) => ({ ...d, key: d.key.trim(), label: d.label.trim(), description: d.description.trim() })),
      formId: draft.formId || null,
      workflowId: draft.workflowId || null,
      isActive: draft.isActive,
    };
    try {
      if (product) await api.patch(`/products/${product._id}`, body);
      else await api.post("/products", body);
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.errors && !Array.isArray(err.errors)) {
        setError(`${err.message}: ${Object.entries(err.errors).map(([k, v]) => `${k} — ${v}`).join("; ")}`);
      } else setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const selectedForm = options?.forms.find((f) => f._id === draft.formId);
  const selectedWorkflow = options?.workflows.find((w) => w._id === draft.workflowId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={product ? `Edit product — ${product.name}` : "New product"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            {product ? "Save product" : "Create product"}
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {error && <Alert tone="danger">{error}</Alert>}

        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Basics</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required htmlFor={`${id}-name`} error={errors.name}>
              <Input id={`${id}-name`} value={draft.name} maxLength={120} invalid={Boolean(errors.name)} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Code" required htmlFor={`${id}-code`} error={errors.code} hint="Unique, e.g. MOTOR-STD">
              <Input id={`${id}-code`} value={draft.code} maxLength={20} className="font-mono uppercase" invalid={Boolean(errors.code)} onChange={(e) => set("code", e.target.value.toUpperCase())} />
            </Field>
            <Field label="Insurance type" required htmlFor={`${id}-type`}>
              <Select id={`${id}-type`} value={draft.type} onChange={(e) => set("type", e.target.value as InsuranceType)}>
                {INSURANCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {titleCase(t)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex items-end pb-2">
              <Checkbox label="Active — customers can file claims" checked={draft.isActive} onChange={(v) => set("isActive", v)} />
            </div>
          </div>
          <Field label="Description" htmlFor={`${id}-desc`}>
            <Textarea id={`${id}-desc`} value={draft.description} maxLength={1000} onChange={(e) => set("description", e.target.value)} />
          </Field>
        </section>

        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Coverage</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Coverage limit" required htmlFor={`${id}-limit`} error={errors.coverageLimit}>
              <Input id={`${id}-limit`} type="number" min={0} value={draft.coverageLimit} invalid={Boolean(errors.coverageLimit)} onChange={(e) => set("coverageLimit", e.target.value)} />
            </Field>
            <Field label="Deductible" htmlFor={`${id}-ded`} error={errors.deductible}>
              <Input id={`${id}-ded`} type="number" min={0} value={draft.deductible} invalid={Boolean(errors.deductible)} onChange={(e) => set("deductible", e.target.value)} />
            </Field>
            <Field label="Claim window (days)" htmlFor={`${id}-window`} error={errors.claimWindowDays} hint="Days after the incident">
              <Input id={`${id}-window`} type="number" min={1} max={3650} value={draft.claimWindowDays} invalid={Boolean(errors.claimWindowDays)} onChange={(e) => set("claimWindowDays", e.target.value)} />
            </Field>
          </div>
        </section>

        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Claim form & workflow</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Claim form" htmlFor={`${id}-form`} hint={selectedForm && !selectedForm.latestVersion ? "This form has no published version yet — claims can't be filed until it's published." : "New claims use the latest published version."}>
              <Select id={`${id}-form`} value={draft.formId} onChange={(e) => set("formId", e.target.value)}>
                <option value="">No form</option>
                {options?.forms.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.name} {f.latestVersion ? `(v${f.latestVersion})` : "(unpublished)"}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Workflow" htmlFor={`${id}-wf`} hint={selectedWorkflow && !selectedWorkflow.latestVersion ? "This workflow has no published version yet." : "Routes submitted claims for review and approval."}>
              <Select id={`${id}-wf`} value={draft.workflowId} onChange={(e) => set("workflowId", e.target.value)}>
                <option value="">No workflow</option>
                {options?.workflows.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.name} {w.latestVersion ? `(v${w.latestVersion})` : "(unpublished)"}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Required documents</h3>
          <RequiredDocumentsEditor docs={draft.requiredDocuments} onChange={(d) => set("requiredDocuments", d)} showErrors={submitted} />
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Eligibility rules</h3>
          <p className="text-xs text-muted">
            Claims are accepted only when these match.
            {draft.formId ? (fieldsLoading ? " Loading form fields…" : " Answers from the linked form are available.") : " Link a form to use its answers."}
          </p>
          <ConditionEditor value={draft.eligibilityRules} onChange={(v) => set("eligibilityRules", v)} fields={eligibilityFields} emptyLabel="No eligibility rules — every claim within the window is accepted" />
        </section>
      </div>
    </Modal>
  );
}
