"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileStack } from "lucide-react";
import { homeFor } from "@/components/app-shell";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/format";
import type { Role } from "@shared/types";

interface DemoAccount {
  email: string;
  name: string;
  role: Role;
  organization: string;
}

const DEMO_PASSWORD = "Password@123";

export default function LoginPage() {
  const { login, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    if (user) router.replace(homeFor(user.role));
  }, [user, router]);

  useEffect(() => {
    api.get<DemoAccount[]>("/auth/demo-accounts").then(setAccounts).catch(() => setAccounts([]));
  }, []);

  const submit = async (e?: React.FormEvent, creds?: { email: string; password: string }) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const me = await login(creds?.email ?? email, creds?.password ?? password);
      router.replace(homeFor(me.role));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const grouped = accounts.reduce<Record<string, DemoAccount[]>>((acc, a) => {
    (acc[a.organization] ??= []).push(a);
    return acc;
  }, {});

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="grid w-full max-w-5xl gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        <Card className="p-6">
          <div className="mb-6 flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-fg">
              <FileStack className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight">ClaimFlow</h1>
              <p className="text-xs text-muted">Claims & approval management</p>
            </div>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Email" htmlFor="email">
              <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Password" htmlFor="password">
              <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            {error && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" className="w-full" loading={busy}>
              Sign in
            </Button>
          </form>
          <p className="mt-4 text-xs text-muted">All organizations, people and claims here are fake demo data.</p>
        </Card>

        <Card className="p-6">
          <h2 className="text-sm font-semibold">Demo accounts</h2>
          <p className="mt-1 text-xs text-muted">
            One click signs in. Every seeded account uses the password <code className="rounded bg-surface-2 px-1">{DEMO_PASSWORD}</code>.
          </p>
          {accounts.length === 0 && <p className="mt-6 text-sm text-muted">No demo accounts found — run <code>npm run seed</code>.</p>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {Object.entries(grouped).map(([org, list]) => (
              <div key={org}>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">{org}</p>
                <div className="space-y-1">
                  {list.map((a) => (
                    <button
                      key={a.email}
                      onClick={() => submit(undefined, { email: a.email, password: DEMO_PASSWORD })}
                      className="flex w-full items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:border-primary hover:bg-primary-soft/40"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{ROLE_LABELS[a.role]}</span>
                        <span className="block truncate text-xs text-muted">{a.email}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
