import { cn } from "./utils";

/** A shimmering placeholder block. Decorative: the wrapping LoadingBlock announces the loading state. */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={cn("skeleton rounded-md", className)} style={style} />;
}

// Deterministic widths so placeholders look like real, uneven content (and match between renders).
const W = ["w-[72%]", "w-[55%]", "w-[83%]", "w-[46%]", "w-[64%]", "w-[38%]", "w-[77%]", "w-[58%]"];
const w = (i: number) => W[i % W.length];

function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div>
      <div className="flex gap-6 border-b border-border px-4 py-3.5">
        {Array.from({ length: cols }, (_, c) => (
          <Skeleton key={c} className={cn("h-2.5", c === 0 ? "w-20" : "w-14", c === cols - 1 && "ml-auto")} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-6 border-b border-border px-4 py-3.5 last:border-0">
          <div className="w-32 shrink-0 space-y-1.5">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className={cn("h-2.5", w(r))} />
          </div>
          {Array.from({ length: cols - 2 }, (_, c) => (
            <div key={c} className="hidden flex-1 space-y-1.5 sm:block">
              <Skeleton className={cn("h-3", w(r + c))} />
              {c % 2 === 0 && <Skeleton className={cn("h-2.5", w(r + c + 3))} />}
            </div>
          ))}
          <Skeleton className="ml-auto h-5 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-border">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-start gap-3 px-4 py-3.5">
          <Skeleton className="mt-0.5 h-8 w-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className={cn("h-3.5", w(r))} />
            <Skeleton className={cn("h-2.5", w(r + 3))} />
          </div>
        </div>
      ))}
    </div>
  );
}

function CardBlock({ className, lines = 3 }: { className?: string; lines?: number }) {
  return (
    <div className={cn("rounded-xl border border-border bg-surface p-5 shadow-xs", className)}>
      <Skeleton className="h-4 w-1/2" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className={cn("h-3", w(i + 2))} />
        ))}
      </div>
    </div>
  );
}

function CardsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <CardBlock key={i} lines={i % 2 ? 2 : 3} />
      ))}
    </div>
  );
}

function PageTitleSkeleton({ actions = true }: { actions?: boolean }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div className="space-y-2.5">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-3.5 w-72 max-w-[60vw]" />
      </div>
      {actions && <Skeleton className="h-9 w-28 rounded-lg" />}
    </div>
  );
}

function FieldPairs({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className={cn("h-3.5", w(i))} />
        </div>
      ))}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div>
      <Skeleton className="mb-4 h-3.5 w-28" />
      <PageTitleSkeleton />
      <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-2.5 bg-surface px-4 py-4">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-5 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="rounded-xl border border-border bg-surface shadow-xs">
          <div className="border-b border-border px-5 py-4">
            <Skeleton className="h-4 w-32" />
          </div>
          <FieldPairs count={8} />
        </div>
        <div className="rounded-xl border border-border bg-surface p-5 shadow-xs">
          <Skeleton className="h-4 w-36" />
          <div className="mt-5 space-y-5">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex gap-3">
                <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className={cn("h-3.5", w(i))} />
                  <Skeleton className={cn("h-2.5", w(i + 4))} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div>
      <Skeleton className="mb-4 h-3.5 w-32" />
      <PageTitleSkeleton actions={false} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="rounded-xl border border-border bg-surface p-6 shadow-xs">
          <div className="mb-6 flex gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-7 w-28 rounded-full" />
            ))}
          </div>
          <div className="space-y-6">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className={cn("h-3", i % 2 ? "w-40" : "w-28")} />
                <Skeleton className={cn("w-full rounded-lg", i === 3 ? "h-20" : "h-9")} />
              </div>
            ))}
          </div>
        </div>
        <CardBlock lines={4} className="self-start" />
      </div>
    </div>
  );
}

function BuilderSkeleton() {
  return (
    <div>
      <Skeleton className="mb-4 h-3.5 w-24" />
      <PageTitleSkeleton />
      <div className="mb-6 flex gap-4 border-b border-border pb-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-4 w-20" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[13rem_minmax(0,1fr)_20rem]">
        <div className="hidden space-y-2 lg:block">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
        <div className="space-y-2 rounded-xl border border-border bg-surface p-3 shadow-xs">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 rounded-lg border border-border px-3 py-3">
              <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className={cn("h-3.5", w(i))} />
                <Skeleton className="h-2.5 w-28" />
              </div>
            </div>
          ))}
        </div>
        <CardBlock lines={5} className="hidden self-start lg:block" />
      </div>
    </div>
  );
}

function ChartBlock({ bars = 12 }: { bars?: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface shadow-xs">
      <div className="space-y-2 border-b border-border px-4 py-3.5">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="h-2.5 w-56" />
      </div>
      <div className="flex h-56 items-end gap-2 px-5 pb-5 pt-6">
        {Array.from({ length: bars }, (_, i) => (
          <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${28 + ((i * 37) % 64)}%` }} />
        ))}
      </div>
    </div>
  );
}

function KpiStrip({ withBar }: { withBar?: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
      <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-3 bg-surface px-5 py-4">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-2.5 w-28" />
          </div>
        ))}
      </div>
      {withBar && (
        <div className="border-t border-border px-5 py-4">
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4">
        <KpiStrip withBar />
        <KpiStrip />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartBlock bars={18} />
        <ChartBlock bars={6} />
      </div>
    </div>
  );
}

function ChartsSkeleton() {
  return (
    <div className="space-y-6">
      <ChartBlock bars={14} />
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartBlock bars={6} />
        <ChartBlock bars={6} />
      </div>
    </div>
  );
}

export type LoadingVariant = "list" | "table" | "cards" | "detail" | "form" | "builder" | "dashboard" | "charts" | "inline";

/** Accessible loading state: shaped skeleton placeholders plus a polite screen-reader announcement. */
export function LoadingBlock({ label = "Loading…", variant = "list", rows, className }: { label?: string; variant?: LoadingVariant; rows?: number; className?: string }) {
  const body = {
    list: <ListSkeleton rows={rows} />,
    table: <TableSkeleton rows={rows} />,
    cards: <CardsSkeleton count={rows} />,
    detail: <DetailSkeleton />,
    form: <FormSkeleton />,
    builder: <BuilderSkeleton />,
    dashboard: <DashboardSkeleton />,
    charts: <ChartsSkeleton />,
    inline: (
      <div className="space-y-2 py-2">
        {Array.from({ length: rows ?? 3 }, (_, i) => (
          <Skeleton key={i} className={cn("h-3", w(i))} />
        ))}
      </div>
    ),
  }[variant];
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {body}
    </div>
  );
}

/** Full-page placeholder shown while the session is checked: sidebar, header and a table page. */
export function ShellSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="min-h-screen lg:pl-64">
      <span className="sr-only">Checking your session…</span>
      <aside aria-hidden className="fixed inset-y-0 left-0 hidden w-64 bg-nav px-3 py-5 lg:block">
        <div className="mb-5 flex items-center gap-2.5 px-2">
          <div className="h-8 w-8 rounded-lg bg-brand" />
          <div className="h-3.5 w-24 rounded bg-white/10" />
        </div>
        <div className="mb-6 h-14 rounded-lg bg-white/[0.06]" />
        <div className="space-y-2.5 px-2">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 py-1">
              <div className="h-4 w-4 rounded bg-white/10" />
              <div className="h-3 rounded bg-white/10" style={{ width: `${48 + ((i * 23) % 40)}%` }} />
            </div>
          ))}
        </div>
      </aside>
      <div aria-hidden className="sticky top-0 flex h-14 items-center gap-3 border-b border-border bg-surface px-4 lg:px-8">
        <Skeleton className="h-9 w-full max-w-sm rounded-lg" />
        <Skeleton className="ml-auto h-6 w-20 rounded-full" />
        <Skeleton className="h-8 w-8 rounded-lg" />
      </div>
      <div aria-hidden className="mx-auto max-w-7xl px-4 py-6 sm:py-8 lg:px-8">
        <PageTitleSkeleton />
        <div className="rounded-xl border border-border bg-surface shadow-xs">
          <TableSkeleton rows={7} />
        </div>
      </div>
    </div>
  );
}
