"use client";

import { useEffect, useId, useState } from "react";
import { Alert, Button, Checkbox, Field, Input, Modal, PasswordInput } from "@/components/ui";
import { api, errorText } from "@/lib/api";

export interface OrganizationRow {
  _id: string;
  name: string;
  slug: string;
  currency: string;
  defaultSlaHours: number;
  isActive: boolean;
  userCount: number;
  claimCount: number;
  createdAt: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const slugify = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);

const EMPTY = { name: "", slug: "", currency: "INR", defaultSlaHours: "72", adminName: "", adminEmail: "", adminPassword: "" };

export function CreateOrganizationModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const id = useId();
  const [form, setForm] = useState(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(EMPTY);
      setSlugTouched(false);
      setSubmitted(false);
      setError(null);
    }
  }, [open]);

  const set = (k: keyof typeof EMPTY, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const sla = Number(form.defaultSlaHours);
  const errors: Partial<Record<keyof typeof EMPTY, string>> = {
    name: form.name.trim().length < 2 ? "At least 2 characters" : undefined,
    slug: !/^[a-z0-9-]{2,50}$/.test(form.slug) ? "Lowercase letters, numbers and dashes" : undefined,
    currency: !/^[A-Za-z]{3}$/.test(form.currency.trim()) ? "3-letter ISO code" : undefined,
    defaultSlaHours: !Number.isInteger(sla) || sla < 1 || sla > 720 ? "1–720 hours" : undefined,
    adminName: form.adminName.trim().length < 2 ? "At least 2 characters" : undefined,
    adminEmail: !EMAIL.test(form.adminEmail.trim()) ? "Enter a valid email" : undefined,
    adminPassword: form.adminPassword.length < 8 ? "At least 8 characters" : undefined,
  };
  const show = (k: keyof typeof EMPTY) => (submitted ? errors[k] : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    setSaving(true);
    setError(null);
    try {
      await api.post("/organizations", {
        name: form.name.trim(),
        slug: form.slug,
        currency: form.currency.trim().toUpperCase(),
        defaultSlaHours: sla,
        admin: { name: form.adminName.trim(), email: form.adminEmail.trim(), password: form.adminPassword },
      });
      onCreated();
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
      title="New organization"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>
            Create organization
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} className="space-y-5" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <fieldset className="space-y-4">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Organization</legend>
          <Field label="Name" required htmlFor={`${id}-name`} error={show("name")}>
            <Input
              id={`${id}-name`}
              value={form.name}
              invalid={Boolean(show("name"))}
              onChange={(e) => {
                set("name", e.target.value);
                if (!slugTouched) set("slug", slugify(e.target.value));
              }}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Slug" required htmlFor={`${id}-slug`} error={show("slug")}>
              <Input
                id={`${id}-slug`}
                className="font-mono"
                value={form.slug}
                invalid={Boolean(show("slug"))}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value.toLowerCase());
                }}
              />
            </Field>
            <Field label="Currency" htmlFor={`${id}-cur`} error={show("currency")}>
              <Input id={`${id}-cur`} maxLength={3} className="uppercase" value={form.currency} invalid={Boolean(show("currency"))} onChange={(e) => set("currency", e.target.value.toUpperCase())} />
            </Field>
            <Field label="Default SLA (h)" htmlFor={`${id}-sla`} error={show("defaultSlaHours")}>
              <Input id={`${id}-sla`} type="number" min={1} max={720} value={form.defaultSlaHours} invalid={Boolean(show("defaultSlaHours"))} onChange={(e) => set("defaultSlaHours", e.target.value)} />
            </Field>
          </div>
        </fieldset>
        <fieldset className="space-y-4">
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">First organization admin</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required htmlFor={`${id}-aname`} error={show("adminName")}>
              <Input id={`${id}-aname`} value={form.adminName} invalid={Boolean(show("adminName"))} onChange={(e) => set("adminName", e.target.value)} />
            </Field>
            <Field label="Email" required htmlFor={`${id}-aemail`} error={show("adminEmail")}>
              <Input id={`${id}-aemail`} type="email" autoComplete="off" value={form.adminEmail} invalid={Boolean(show("adminEmail"))} onChange={(e) => set("adminEmail", e.target.value)} />
            </Field>
          </div>
          <Field label="Temporary password" required htmlFor={`${id}-apw`} error={show("adminPassword")} hint="Min. 8 characters">
            <PasswordInput id={`${id}-apw`} autoComplete="new-password" value={form.adminPassword} invalid={Boolean(show("adminPassword"))} onChange={(e) => set("adminPassword", e.target.value)} />
          </Field>
        </fieldset>
      </form>
    </Modal>
  );
}

export function EditOrganizationModal({ org, onClose, onSaved }: { org: OrganizationRow | null; onClose: () => void; onSaved: () => void }) {
  const id = useId();
  const [form, setForm] = useState({ name: "", currency: "", defaultSlaHours: "", isActive: true });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (org) {
      setForm({ name: org.name, currency: org.currency, defaultSlaHours: String(org.defaultSlaHours), isActive: org.isActive });
      setError(null);
    }
  }, [org]);

  const sla = Number(form.defaultSlaHours);
  const errors = {
    name: form.name.trim().length < 2 ? "At least 2 characters" : undefined,
    currency: !/^[A-Za-z]{3}$/.test(form.currency.trim()) ? "3-letter ISO code" : undefined,
    sla: !Number.isInteger(sla) || sla < 1 || sla > 720 ? "1–720 hours" : undefined,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org || Object.values(errors).some(Boolean)) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/organizations/${org._id}`, { name: form.name.trim(), currency: form.currency.trim().toUpperCase(), defaultSlaHours: sla, isActive: form.isActive });
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(org)}
      onClose={onClose}
      title={org ? `Edit ${org.name}` : "Edit organization"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>
            Save changes
          </Button>
        </>
      }
    >
      {org && (
        <form id={`${id}-form`} onSubmit={submit} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Name" required htmlFor={`${id}-name`} error={errors.name}>
            <Input id={`${id}-name`} value={form.name} invalid={Boolean(errors.name)} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Currency" htmlFor={`${id}-cur`} error={errors.currency}>
              <Input id={`${id}-cur`} maxLength={3} className="uppercase" value={form.currency} invalid={Boolean(errors.currency)} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))} />
            </Field>
            <Field label="Default SLA (hours)" htmlFor={`${id}-sla`} error={errors.sla}>
              <Input id={`${id}-sla`} type="number" min={1} max={720} value={form.defaultSlaHours} invalid={Boolean(errors.sla)} onChange={(e) => setForm((f) => ({ ...f, defaultSlaHours: e.target.value }))} />
            </Field>
          </div>
          <Checkbox label="Active — members can sign in and file claims" checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} />
          {!form.isActive && org.isActive && <Alert tone="warning">Deactivating stops every user in this organization from signing in. All data is kept and you can reactivate later.</Alert>}
        </form>
      )}
    </Modal>
  );
}
