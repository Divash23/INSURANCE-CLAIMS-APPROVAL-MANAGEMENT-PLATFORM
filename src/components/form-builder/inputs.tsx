"use client";

import { useId } from "react";
import { Input, Label } from "@/components/ui";

/** Small labelled controls shared by the properties panels. */

export function NumberProp({ label, value, onChange, min, step, placeholder }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; min?: number; step?: number | "any"; placeholder?: string }) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input id={id} type="number" min={min} step={step ?? "any"} placeholder={placeholder} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
    </div>
  );
}

export function TextProp({ label, value, onChange, placeholder, hint, error, mono }: { label: string; value: string | undefined; onChange: (v: string) => void; placeholder?: string; hint?: string; error?: string; mono?: boolean }) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input id={id} invalid={Boolean(error)} aria-invalid={error ? true : undefined} className={mono ? "font-mono text-xs" : undefined} placeholder={placeholder} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      {hint && !error && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

export function Toggle({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3">
      <label htmlFor={id} className="cursor-pointer text-sm">
        <span className="font-medium">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${checked ? "bg-primary" : "bg-border"}`}
      >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition ${checked ? "translate-x-4" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

export function PanelSection({ title, children, description }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 border-t border-border px-4 py-4 first:border-t-0">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}

/** Drops undefined / empty values so the saved JSON stays minimal. */
export function compact<T extends object>(obj: T): T | undefined {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0));
  return entries.length ? (Object.fromEntries(entries) as T) : undefined;
}
