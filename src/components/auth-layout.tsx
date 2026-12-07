import { Check, FileStack } from "lucide-react";
import { cn } from "./ui";

/** Static picture of a claim moving through its approval steps, drawn like the real claim timeline. */
function ClaimRoutePreview() {
  const stages = [
    { name: "Initial review", meta: "Claims officer", state: "done" },
    { name: "Fraud check", meta: "2 of 2 approvals", state: "done" },
    { name: "Senior approval", meta: "Due in 6h", state: "current" },
  ] as const;
  return (
    <div aria-hidden className="rounded-xl border border-nav-border bg-white/[0.03] p-4 shadow-lg">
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

/** Shared frame for the sign-in and sign-up pages: brand panel on large screens, form on the right. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="hidden flex-col justify-between bg-nav px-10 py-10 text-nav-fg lg:flex xl:px-14">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white shadow-sm ring-1 ring-white/15">
            <FileStack className="h-[18px] w-[18px]" />
          </div>
          <span className="text-base font-semibold tracking-tight text-white">ClaimFlow</span>
        </div>

        <div className="max-w-md">
          <h2 className="text-[28px] font-semibold leading-[1.2] tracking-[-0.02em] text-white">Claims, approvals and audit in one workspace.</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-nav-muted">
            Insurers set up their own products, claim forms and approval steps. Customers file claims online and can follow every decision.
          </p>
          <div className="mt-9">
            <ClaimRoutePreview />
          </div>
        </div>

        <p className="text-xs text-nav-muted">© {new Date().getFullYear()} ClaimFlow</p>
      </aside>

      <main className="flex items-center justify-center bg-surface px-5 py-12 sm:px-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white shadow-sm">
              <FileStack className="h-[18px] w-[18px]" />
            </div>
            <span className="text-base font-semibold tracking-tight">ClaimFlow</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
