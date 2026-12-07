"use client";

import { useEffect, useId, useState } from "react";
import type { Role } from "@shared/types";
import { Alert, Button, Checkbox, Field, Input, Modal, Select } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { ROLE_LABELS } from "@/lib/format";

export const ASSIGNABLE_ROLES = ["org_admin", "claims_officer", "reviewer", "customer"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export interface UserRow {
  _id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  phone: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organizationId: { _id: string; name: string } | null;
}

export interface OrgOption {
  _id: string;
  name: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function RoleSelect({ id, value, onChange }: { id: string; value: AssignableRole; onChange: (r: AssignableRole) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value as AssignableRole)}>
      {ASSIGNABLE_ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]}
        </option>
      ))}
    </Select>
  );
}

export function CreateUserModal({ open, onClose, onCreated, orgs, isSuperAdmin }: { open: boolean; onClose: () => void; onCreated: () => void; orgs: OrgOption[]; isSuperAdmin: boolean }) {
  const id = useId();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "claims_officer" as AssignableRole, title: "", phone: "", organizationId: "" });
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm({ name: "", email: "", password: "", role: "claims_officer", title: "", phone: "", organizationId: "" });
      setSubmitted(false);
      setError(null);
    }
  }, [open]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const errors = {
    name: form.name.trim().length < 2 ? "At least 2 characters" : undefined,
    email: !EMAIL.test(form.email.trim()) ? "Enter a valid email" : undefined,
    password: form.password.length < 8 ? "At least 8 characters" : undefined,
    organizationId: isSuperAdmin && !form.organizationId ? "Choose an organization" : undefined,
  };
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    setSaving(true);
    setError(null);
    try {
      await api.post("/users", {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        title: form.title.trim() || undefined,
        phone: form.phone.trim() || undefined,
        organizationId: isSuperAdmin ? form.organizationId : undefined,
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
      title="Invite user"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>
            Create user
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        {isSuperAdmin && (
          <Field label="Organization" required htmlFor={`${id}-org`} error={show("organizationId")}>
            <Select id={`${id}-org`} value={form.organizationId} invalid={Boolean(show("organizationId"))} onChange={(e) => set("organizationId", e.target.value)}>
              <option value="">Select organization…</option>
              {orgs.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required htmlFor={`${id}-name`} error={show("name")}>
            <Input id={`${id}-name`} value={form.name} autoComplete="off" invalid={Boolean(show("name"))} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Email" required htmlFor={`${id}-email`} error={show("email")}>
            <Input id={`${id}-email`} type="email" autoComplete="off" value={form.email} invalid={Boolean(show("email"))} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label="Role" required htmlFor={`${id}-role`}>
            <RoleSelect id={`${id}-role`} value={form.role} onChange={(r) => set("role", r)} />
          </Field>
          <Field label="Temporary password" required htmlFor={`${id}-pw`} error={show("password")} hint="Min. 8 characters — share it securely">
            <Input id={`${id}-pw`} type="password" autoComplete="new-password" value={form.password} invalid={Boolean(show("password"))} onChange={(e) => set("password", e.target.value)} />
          </Field>
          <Field label="Job title" htmlFor={`${id}-title`}>
            <Input id={`${id}-title`} value={form.title} maxLength={100} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label="Phone" htmlFor={`${id}-phone`}>
            <Input id={`${id}-phone`} type="tel" value={form.phone} maxLength={30} onChange={(e) => set("phone", e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

export function EditUserModal({ user, onClose, onSaved, isSelf }: { user: UserRow | null; onClose: () => void; onSaved: () => void; isSelf: boolean }) {
  const id = useId();
  const [form, setForm] = useState({ name: "", title: "", phone: "", role: "claims_officer" as AssignableRole, isActive: true, password: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setForm({ name: user.name, title: user.title ?? "", phone: user.phone ?? "", role: (user.role === "super_admin" ? "org_admin" : user.role) as AssignableRole, isActive: user.isActive, password: "" });
      setError(null);
    }
  }, [user]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const nameError = form.name.trim().length < 2 ? "At least 2 characters" : undefined;
  const pwError = form.password && form.password.length < 8 ? "At least 8 characters" : undefined;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || nameError || pwError) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/users/${user._id}`, {
        name: form.name.trim(),
        title: form.title.trim(),
        phone: form.phone.trim(),
        ...(isSelf ? {} : { role: form.role, isActive: form.isActive }),
        ...(form.password ? { password: form.password } : {}),
      });
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      title={user ? `Edit ${user.name}` : "Edit user"}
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
      {user && (
        <form id={`${id}-form`} onSubmit={submit} className="space-y-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <p className="text-sm text-muted">{user.email}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required htmlFor={`${id}-name`} error={nameError}>
              <Input id={`${id}-name`} value={form.name} invalid={Boolean(nameError)} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Role" htmlFor={`${id}-role`} hint={isSelf ? "You can't change your own role" : undefined}>
              {isSelf ? <Input id={`${id}-role`} value={ROLE_LABELS[user.role]} disabled /> : <RoleSelect id={`${id}-role`} value={form.role} onChange={(r) => set("role", r)} />}
            </Field>
            <Field label="Job title" htmlFor={`${id}-title`}>
              <Input id={`${id}-title`} value={form.title} maxLength={100} onChange={(e) => set("title", e.target.value)} />
            </Field>
            <Field label="Phone" htmlFor={`${id}-phone`}>
              <Input id={`${id}-phone`} type="tel" value={form.phone} maxLength={30} onChange={(e) => set("phone", e.target.value)} />
            </Field>
          </div>
          <Field label="Reset password" htmlFor={`${id}-pw`} error={pwError} hint="Leave blank to keep the current password">
            <Input id={`${id}-pw`} type="password" autoComplete="new-password" value={form.password} invalid={Boolean(pwError)} onChange={(e) => set("password", e.target.value)} />
          </Field>
          <Checkbox label={isSelf ? "Active (you can't deactivate yourself)" : "Active — can sign in"} checked={form.isActive} disabled={isSelf} onChange={(v) => set("isActive", v)} />
        </form>
      )}
    </Modal>
  );
}
