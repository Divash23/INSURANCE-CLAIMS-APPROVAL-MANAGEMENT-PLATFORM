"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { CLAIM_STATUSES, INSURANCE_TYPES, PRIORITIES, type ClaimStatus } from "@shared/types";
import { StatusChips } from "@/components/dashboard/insight-filters";
import { Button, Card, Checkbox, cn, Input, Label, Select } from "@/components/ui";
import { titleCase } from "@/lib/format";

/** Text input that keeps local state and commits to `onCommit` after the user pauses typing. */
export function DebouncedInput({ value, onCommit, delay = 350, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string; onCommit: (v: string) => void; delay?: number; invalid?: boolean }) {
  const [local, setLocal] = useState(value);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  const lastCommitted = useRef(value);
  // External changes (back button, "clear filters") win over local state; echoes of our own commit don't.
  useEffect(() => {
    if (value !== lastCommitted.current) setLocal(value);
    lastCommitted.current = value;
  }, [value]);
  useEffect(() => {
    if (local.trim() === lastCommitted.current) return;
    const t = setTimeout(() => {
      lastCommitted.current = local.trim();
      commit.current(local.trim());
    }, delay);
    return () => clearTimeout(t);
  }, [local, delay]);
  return <Input {...props} value={local} onChange={(e) => setLocal(e.target.value)} />;
}

export interface ClaimFilterValues {
  search: string;
  status: ClaimStatus[];
  insuranceType: string;
  priority: string;
  from: string;
  to: string;
  minAmount: string;
  maxAmount: string;
  overdue: boolean;
}

export const FILTER_KEYS = ["search", "status", "insuranceType", "priority", "from", "to", "minAmount", "maxAmount", "overdue"] as const;

export function ClaimsFilters({
  values,
  onChange,
  onClear,
  isCustomer,
}: {
  values: ClaimFilterValues;
  onChange: (patch: Partial<Record<(typeof FILTER_KEYS)[number], string | undefined>>) => void;
  onClear: () => void;
  isCustomer: boolean;
}) {
  const uid = useId();
  const advancedCount = [values.status.length > 0, values.insuranceType, values.priority, values.from || values.to, values.minAmount || values.maxAmount].filter(Boolean).length;
  const [open, setOpen] = useState(advancedCount > 0);
  const anyActive = advancedCount > 0 || Boolean(values.search) || values.overdue;
  const amountInvalid = Boolean(values.minAmount && values.maxAmount && Number(values.minAmount) > Number(values.maxAmount));
  const statusOptions = isCustomer ? CLAIM_STATUSES : CLAIM_STATUSES.filter((s) => s !== "draft");

  return (
    <Card className="mb-4 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <DebouncedInput
            type="search"
            aria-label="Search claims"
            placeholder={isCustomer ? "Search claim #, policy or product" : "Search claim #, customer, policy or product"}
            className="pl-8"
            value={values.search}
            onCommit={(v) => onChange({ search: v || undefined })}
          />
        </div>
        <Button variant="secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={`${uid}-panel`}>
          <SlidersHorizontal className="h-4 w-4" /> Filters
          {advancedCount > 0 && <span className="tabular rounded-full bg-primary px-1.5 text-xs text-primary-fg">{advancedCount}</span>}
        </Button>
        {!isCustomer && (
          <div className="px-1">
            <Checkbox label="Overdue only" checked={values.overdue} onChange={(v) => onChange({ overdue: v ? "true" : undefined })} />
          </div>
        )}
        {anyActive && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X className="h-3.5 w-3.5" /> Clear
          </Button>
        )}
      </div>

      <div id={`${uid}-panel`} hidden={!open} className={cn("mt-3 border-t border-border pt-3", !open && "hidden")}>
        <p className="mb-1.5 text-xs font-medium text-muted">Status</p>
        <StatusChips value={values.status} options={statusOptions} onChange={(s) => onChange({ status: s.length ? s.join(",") : undefined })} />
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <div>
            <Label htmlFor={`${uid}-type`}>Insurance type</Label>
            <Select id={`${uid}-type`} value={values.insuranceType} onChange={(e) => onChange({ insuranceType: e.target.value || undefined })}>
              <option value="">All types</option>
              {INSURANCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {titleCase(t)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${uid}-priority`}>Priority</Label>
            <Select id={`${uid}-priority`} value={values.priority} onChange={(e) => onChange({ priority: e.target.value || undefined })}>
              <option value="">Any priority</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {titleCase(p)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${uid}-from`}>Created from</Label>
            <Input id={`${uid}-from`} type="date" value={values.from} max={values.to || undefined} onChange={(e) => onChange({ from: e.target.value || undefined })} />
          </div>
          <div>
            <Label htmlFor={`${uid}-to`}>Created to</Label>
            <Input id={`${uid}-to`} type="date" value={values.to} min={values.from || undefined} onChange={(e) => onChange({ to: e.target.value || undefined })} />
          </div>
          <div>
            <Label htmlFor={`${uid}-min`}>Min amount</Label>
            <DebouncedInput id={`${uid}-min`} type="number" inputMode="numeric" min={0} placeholder="0" value={values.minAmount} invalid={amountInvalid} onCommit={(v) => onChange({ minAmount: v || undefined })} />
          </div>
          <div>
            <Label htmlFor={`${uid}-max`}>Max amount</Label>
            <DebouncedInput id={`${uid}-max`} type="number" inputMode="numeric" min={0} placeholder="Any" value={values.maxAmount} invalid={amountInvalid} onCommit={(v) => onChange({ maxAmount: v || undefined })} />
          </div>
        </div>
        {amountInvalid && <p className="mt-2 text-xs text-danger">Min amount is greater than max amount.</p>}
      </div>
    </Card>
  );
}
