"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Check, ClipboardCheck, FileStack, GitBranch, Layers, Loader2, ScrollText, ShieldCheck, UserCog, UserRound, Users } from "lucide-react";
import { homeFor } from "@/components/app-shell";
import { Alert, Button, cn, Field, Input } from "@/components/ui";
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

const ROLE_ORDER: Role[] = ["org_admin", "claims_officer", "reviewer", "customer", "super_admin"];
const ROLE_ICONS: Record<Role, React.ComponentType<{ className?: string }>> = {
  super_admin: ShieldCheck,
  org_admin: UserCog,
  claims_officer: ClipboardCheck,
  reviewer: Users,
  customer: UserRound,
};
const ROLE_HINTS: Record<Role, string> = {
  super_admin: "Organizations and platform reports",
  org_admin: "Products, forms, workflows and rules",
  claims_officer: "First review of submitted claims",
  reviewer: "Approval and fraud-check stages",
  customer: "File and track your own claims",
};

const CAPABILITIES = [
  { icon: Building2, text: "Strict data isolation between insurers" },
  { icon: Layers, text: "Versioned forms and approval workflows" },
  { icon: GitBranch, text: "Rule-based routing and parallel approvals" },
  { icon: ScrollText, text: "Complete audit trail on every decision" },
];

/** Static illustration of a claim moving through its workflow — mirrors the real claim timeline. */
function RouteIllustration() {
  const stages = [
    { name: "Initial review", meta: "Claims officer", state: "done" },
    { name: "Fraud check", meta: "2 of 2 approvals", state: "done" },
    { name: "Senior approval", meta: "Due in 6h", state: "current" },
  ] as const;
  return (
    <div className="rounded-xl border border-nav-border bg-white/[0.03] p-4 shadow-lg">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-nav-fg">CLM-2026-00042</p>
          <p className="text-xs text-nav-muted">Motor · Collision · ₹1,89,000</p>
        </div>
        <span className="rounded-full bg-[#a78bfa]/15 px-2 py-0.5 text-[11px] font-medium text-[#c4b5fd] ring-1 ring-inset ring-[#a78bfa]/25">Pending approval</span>
      </div>
      <ol className="space-y-2.5">
        {stages.map((s, i) => (
          <li key={s.name} className="flex items-center gap-3">
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                s.state === "done" ? "bg-[#22c55e]/15 text-[#86efac]" : "bg-nav-active text-nav-accent ring-1 ring-nav-accent/40",
              )}
            >
              {s.state === "done" ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className="min-w-0 flex-1 text-[13px] text-nav-fg">{s.name}</span>
            <span className={cn("text-xs", s.state === "current" ? "text-nav-accent" : "text-nav-muted")}>{s.meta}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function LoginPage() {
  const { login, user } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [org, setOrg] = useState<string>("");

  useEffect(() => {
    if (user) router.replace(homeFor(user.role));
  }, [user, router]);

  useEffect(() => {
    api
      .get<DemoAccount[]>("/auth/demo-accounts")
      .then((list) => {
        setAccounts(list);
        setOrg((current) => current || list.find((a) => a.role !== "super_admin")?.organization || list[0]?.organization || "");
      })
      .catch(() => setAccounts([]))
      .finally(() => setLoadingAccounts(false));
  }, []);

  const submit = async (e?: React.FormEvent, creds?: { email: string; password: string }) => {
    e?.preventDefault();
    const target = creds?.email ?? "form";
    setBusy(target);
    setError("");
    try {
      const me = await login(creds?.email ?? email, creds?.password ?? password);
      router.replace(homeFor(me.role));
    } catch (err) {
      setError(errorText(err));
      setBusy(null);
    }
  };

  const orgs = Array.from(new Set(accounts.map((a) => a.organization)));
  const visible = accounts.filter((a) => a.organization === org).sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-nav px-10 py-10 text-nav-fg lg:flex xl:px-14">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white shadow-sm ring-1 ring-white/15">
            <FileStack className="h-[18px] w-[18px]" />
          </div>
          <span className="text-base font-semibold tracking-tight text-white">ClaimFlow</span>
        </div>

        <div className="max-w-md">
          <h2 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] text-white">Claims, approvals and audit in one workspace.</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-nav-muted">
            Insurers configure their own products, claim forms and approval routes. Every claim keeps the exact versions it was filed under.
          </p>
          <ul className="mt-7 space-y-3">
            {CAPABILITIES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-nav-fg">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-nav-hover ring-1 ring-nav-border">
                  <Icon className="h-3.5 w-3.5 text-nav-accent" />
                </span>
                {text}
              </li>
            ))}
          </ul>
          <div className="mt-9">
            <RouteIllustration />
          </div>
        </div>

        <p className="text-xs text-nav-muted">Demo environment. All organizations, people and claims are fictional.</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[480px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white">
              <FileStack className="h-[18px] w-[18px]" />
            </div>
            <span className="text-base font-semibold tracking-tight">ClaimFlow</span>
          </div>

          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Sign in</h1>
          <p className="mt-1.5 text-sm text-muted">Use your work email, or open the app as one of the demo users below.</p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <Field label="Email" htmlFor="email">
              <Input id="email" type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Password" htmlFor="password">
              <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            {error && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" className="h-10 w-full" loading={busy === "form"} disabled={busy !== null && busy !== "form"}>
              Sign in
            </Button>
          </form>

          <div className="my-8 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-border" />
            Demo accounts
            <span className="h-px flex-1 bg-border" />
          </div>

          {loadingAccounts ? (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading demo accounts…
            </div>
          ) : accounts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-5 text-center text-sm text-muted">
              No demo accounts found. Run <code className="rounded bg-surface-2 px-1 py-0.5 text-[13px]">npm run seed</code> and reload.
            </p>
          ) : (
            <>
              <div role="tablist" aria-label="Organization" className="flex gap-1 overflow-x-auto rounded-lg bg-surface-2 p-1 ring-1 ring-inset ring-border">
                {orgs.map((o) => (
                  <button
                    key={o}
                    role="tab"
                    aria-selected={org === o}
                    onClick={() => setOrg(o)}
                    className={cn(
                      "min-w-0 flex-1 truncate whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                      org === o ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
                    )}
                  >
                    {o.replace(/ (General Insurance|Mutual|Cover Ltd)$/, "")}
                  </button>
                ))}
              </div>

              <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-xs" role="tabpanel">
                {visible.map((a) => {
                  const Icon = ROLE_ICONS[a.role];
                  const loadingThis = busy === a.email;
                  return (
                    <li key={a.email}>
                      <button
                        onClick={() => submit(undefined, { email: a.email, password: DEMO_PASSWORD })}
                        disabled={busy !== null}
                        className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/70 disabled:cursor-wait"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{ROLE_LABELS[a.role]}</span>
                          <span className="block truncate text-xs text-muted">{ROLE_HINTS[a.role]}</span>
                        </span>
                        <span className="hidden max-w-[11rem] truncate text-xs text-muted sm:block">{a.email}</span>
                        {loadingThis ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                        ) : (
                          <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-muted">
                One click signs in. Every demo account uses the password <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-text">{DEMO_PASSWORD}</code>.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
