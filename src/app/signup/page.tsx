"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileStack } from "lucide-react";
import { homeFor } from "@/components/app-shell";
import { Alert, Button, Field, Input, Select, Skeleton } from "@/components/ui";
import { api, ApiError, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";

interface OrgOption {
  id: string;
  name: string;
}

type FormKey = "organizationId" | "name" | "email" | "password" | "confirm";

export default function SignupPage() {
  const { register, user } = useAuth();
  const router = useRouter();
  const [orgs, setOrgs] = useState<OrgOption[] | null>(null);
  const [form, setForm] = useState<Record<FormKey, string>>({ organizationId: "", name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Partial<Record<FormKey, string>>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) router.replace(homeFor(user.role));
  }, [user, router]);

  useEffect(() => {
    api
      .get<OrgOption[]>("/auth/organizations")
      .then(setOrgs)
      .catch((err) => {
        setOrgs([]);
        setError(errorText(err));
      });
  }, []);

  const set = (key: FormKey) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const local: Partial<Record<FormKey, string>> = {};
    if (!form.organizationId) local.organizationId = "Choose your insurance company";
    if (form.name.trim().length < 2) local.name = "Enter your full name";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) local.email = "Enter a valid email address";
    if (form.password.length < 8) local.password = "Use at least 8 characters";
    if (form.confirm !== form.password) local.confirm = "Passwords do not match";
    setErrors(local);
    if (Object.keys(local).length) return;

    setBusy(true);
    setError("");
    try {
      const me = await register({ organizationId: form.organizationId, name: form.name, email: form.email, password: form.password });
      router.replace(homeFor(me.role));
    } catch (err) {
      // Server validation errors come back as { "body.email": "..." }
      if (err instanceof ApiError && err.errors && !Array.isArray(err.errors)) {
        const fieldErrors: Partial<Record<FormKey, string>> = {};
        for (const [path, message] of Object.entries(err.errors)) fieldErrors[path.replace(/^body\./, "") as FormKey] = message;
        setErrors(fieldErrors);
      }
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
            <FileStack className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">Create your account</h1>
          <p className="mt-1.5 text-sm text-muted">File and track your insurance claims online</p>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm">
          <Field label="Insurance company" htmlFor="organizationId" error={errors.organizationId}>
            {orgs === null ? (
              <Skeleton className="h-9 w-full" />
            ) : (
              <Select id="organizationId" value={form.organizationId} onChange={set("organizationId")} invalid={Boolean(errors.organizationId)}>
                <option value="">Select your insurer</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Full name" htmlFor="name" error={errors.name}>
            <Input id="name" autoComplete="name" value={form.name} onChange={set("name")} required minLength={2} invalid={Boolean(errors.name)} />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email}>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={set("email")} required invalid={Boolean(errors.email)} />
          </Field>
          <Field label="Password" htmlFor="password" error={errors.password} hint="At least 8 characters">
            <Input id="password" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} required invalid={Boolean(errors.password)} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm" error={errors.confirm}>
            <Input id="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} required invalid={Boolean(errors.confirm)} />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" className="h-10 w-full" loading={busy}>
            Create account
          </Button>
          <p className="text-center text-xs text-muted">Staff accounts are created by your organization admin.</p>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
