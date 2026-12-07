"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { ConditionGroup, RuleAction } from "@shared/types";
import { ConditionEditor, contextFields } from "@/components/condition-editor";
import { useFormFields } from "@/components/products/use-form-fields";
import { Alert, Button, Checkbox, Field, Input, Modal, Textarea, cn } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { ActionsEditor } from "./actions-editor";
import { actionError, type ProductLite, type RuleRow } from "./types";

interface Draft {
  name: string;
  description: string;
  productIds: string[];
  order: number;
  stopProcessing: boolean;
  isActive: boolean;
  condition: ConditionGroup | undefined;
  actions: RuleAction[];
}

function toDraft(rule: RuleRow | null, nextOrder: number): Draft {
  if (!rule) return { name: "", description: "", productIds: [], order: nextOrder, stopProcessing: false, isActive: true, condition: undefined, actions: [{ type: "require_senior_approval" }] };
  return {
    name: rule.name,
    description: rule.description ?? "",
    productIds: rule.productIds.map((p) => p._id),
    order: rule.order,
    stopProcessing: rule.stopProcessing,
    isActive: rule.isActive,
    condition: rule.condition?.conditions.length ? rule.condition : undefined,
    actions: rule.actions,
  };
}

export function RuleEditorModal({
  open,
  rule,
  products,
  nextOrder,
  onClose,
  onSaved,
}: {
  open: boolean;
  rule: RuleRow | null;
  products: ProductLite[];
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => toDraft(rule, nextOrder));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(toDraft(rule, nextOrder));
      setSubmitted(false);
      setError(null);
    }
  }, [open, rule, nextOrder]);

  // Offer answer fields from the form of the first selected product (or any product with a form).
  const formId = useMemo(() => {
    const scoped = draft.productIds.length ? products.filter((p) => draft.productIds.includes(p._id)) : products;
    const withForm = scoped.find((p) => p.formId);
    return withForm ? (typeof withForm.formId === "string" ? withForm.formId : (withForm.formId?._id ?? null)) : null;
  }, [draft.productIds, products]);
  const { fields: formFields } = useFormFields(open ? formId : null);
  const fields = useMemo(() => contextFields(formFields), [formFields]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const nameError = draft.name.trim().length < 2 ? "Name must be at least 2 characters" : undefined;
  const invalid = Boolean(nameError) || draft.actions.length === 0 || draft.actions.some((a) => actionError(a));

  const save = async () => {
    setSubmitted(true);
    if (invalid) return;
    setSaving(true);
    setError(null);
    const body = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      productIds: draft.productIds,
      order: draft.order,
      stopProcessing: draft.stopProcessing,
      isActive: draft.isActive,
      condition: draft.condition ?? { combinator: "and", conditions: [] },
      actions: draft.actions,
    };
    try {
      if (rule) await api.patch(`/rules/${rule._id}`, body);
      else await api.post("/rules", body);
      onSaved();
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
      title={rule ? `Edit rule — ${rule.name}` : "New business rule"}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            {rule ? "Save rule" : "Create rule"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Field label="Name" required htmlFor={`${id}-name`} error={submitted ? nameError : undefined}>
            <Input id={`${id}-name`} value={draft.name} maxLength={120} invalid={submitted && Boolean(nameError)} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Order" htmlFor={`${id}-order`} hint="Lower runs first">
            <Input id={`${id}-order`} type="number" min={0} max={10000} value={draft.order} onChange={(e) => set("order", Math.max(0, Math.round(Number(e.target.value) || 0)))} />
          </Field>
        </div>
        <Field label="Description" htmlFor={`${id}-desc`}>
          <Textarea id={`${id}-desc`} value={draft.description} maxLength={500} onChange={(e) => set("description", e.target.value)} />
        </Field>

        <fieldset>
          <legend className="mb-1 text-sm font-medium">Applies to products</legend>
          <p className="mb-2 text-xs text-muted">Leave all unselected to apply the rule to every product.</p>
          {products.length === 0 ? (
            <p className="text-xs text-muted">No products yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {products.map((p) => {
                const on = draft.productIds.includes(p._id);
                return (
                  <button
                    type="button"
                    key={p._id}
                    aria-pressed={on}
                    onClick={() => set("productIds", on ? draft.productIds.filter((x) => x !== p._id) : [...draft.productIds, p._id])}
                    className={cn("rounded-full border px-2.5 py-1 text-xs font-medium transition", on ? "border-primary bg-primary-soft text-primary" : "border-border text-muted hover:text-text")}
                  >
                    {p.name} <span className="font-mono opacity-70">{p.code}</span>
                  </button>
                );
              })}
            </div>
          )}
        </fieldset>

        <section className="space-y-2">
          <h3 className="text-sm font-medium">When</h3>
          <ConditionEditor value={draft.condition} onChange={(v) => set("condition", v)} fields={fields} emptyLabel="No conditions — matches every claim" />
          <p className="text-xs text-muted">Use paths like data.&lt;field_key&gt; or flags.&lt;name&gt; for form answers and flags set by earlier rules.</p>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-medium">Then</h3>
          <ActionsEditor actions={draft.actions} onChange={(a) => set("actions", a)} showErrors={submitted} />
        </section>

        <div className="space-y-2 border-t border-border pt-4">
          <Checkbox label="Active" checked={draft.isActive} onChange={(v) => set("isActive", v)} />
          <Checkbox label="Stop processing later rules when this rule matches" checked={draft.stopProcessing} onChange={(v) => set("stopProcessing", v)} />
        </div>
      </div>
    </Modal>
  );
}
