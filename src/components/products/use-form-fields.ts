"use client";

import { useEffect, useState } from "react";
import { indexFields } from "@shared/form-engine";
import type { FormField, FormSchema } from "@shared/types";
import type { ConditionFieldOption } from "@/components/condition-editor";
import { api } from "@/lib/api";

function kindOf(field: FormField): ConditionFieldOption["kind"] | null {
  switch (field.type) {
    case "number":
    case "calculated":
      return "number";
    case "date":
      return "date";
    case "select":
    case "radio":
      return "choice";
    case "checkbox":
      return field.options?.length ? "choice" : "boolean";
    case "text":
    case "textarea":
      return "text";
    default:
      return null; // file & group fields can't be used in conditions
  }
}

/** Converts a form schema into condition-editor options (top-level answerable fields only). */
export function formConditionFields(schema: FormSchema): ConditionFieldOption[] {
  const out: ConditionFieldOption[] = [];
  for (const [key, meta] of indexFields(schema)) {
    if (meta.groupKey) continue;
    const kind = kindOf(meta.field);
    if (!kind) continue;
    out.push({ value: key, label: meta.field.label || key, kind, options: meta.field.options });
  }
  return out;
}

/** Loads a form's draft schema and returns its fields as condition options (keys without `data.` prefix). */
export function useFormFields(formId: string | null | undefined): { fields: ConditionFieldOption[]; loading: boolean } {
  const [fields, setFields] = useState<ConditionFieldOption[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!formId) {
      setFields([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .get<{ draftSchema: FormSchema }>(`/forms/${formId}`)
      .then((form) => !cancelled && setFields(formConditionFields(form.draftSchema)))
      .catch(() => !cancelled && setFields([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [formId]);
  return { fields, loading };
}
