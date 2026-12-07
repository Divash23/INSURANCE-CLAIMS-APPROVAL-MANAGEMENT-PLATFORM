"use client";

import { useEffect, useId, useState } from "react";
import { RotateCcw } from "lucide-react";
import { CLAIM_STATUSES, INSURANCE_TYPES, type ClaimStatus, type InsuranceType } from "@shared/types";
import { Button, Card, cn, Input, Label, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { STATUS_LABELS, titleCase } from "@/lib/format";
import { EMPTY_INSIGHT_FILTERS, type InsightFilterState, type OrganizationOption } from "./types";

/** Organization picker for the super admin (platform-wide view by default). */
export function OrganizationSelect({ value, onChange, id }: { value: string; onChange: (id: string) => void; id?: string }) {
  const [orgs, setOrgs] = useState<OrganizationOption[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api
      .get<OrganizationOption[]>("/organizations")
      .then(setOrgs)
      .catch(() => setFailed(true));
  }, []);
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={failed}>
      <option value="">All organizations</option>
      {orgs.map((o) => (
        <option key={o._id} value={o._id}>
          {o.name}
        </option>
      ))}
    </Select>
  );
}

/** Toggle chips for a multi-select over a small fixed set (claim statuses). */
export function StatusChips({ value, onChange, options = CLAIM_STATUSES.filter((s) => s !== "draft") }: { value: ClaimStatus[]; onChange: (v: ClaimStatus[]) => void; options?: readonly ClaimStatus[] }) {
  const toggle = (s: ClaimStatus) => onChange(value.includes(s) ? value.filter((x) => x !== s) : [...value, s]);
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
      {options.map((s) => {
        const on = value.includes(s);
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(s)}
            className={cn(
              "h-7 rounded-full border px-2.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
              on ? "border-primary bg-primary-soft text-primary" : "border-border bg-surface text-muted hover:text-text",
            )}
          >
            {STATUS_LABELS[s]}
          </button>
        );
      })}
    </div>
  );
}

/** Filter bar used by the dashboard and reports: date range, insurance type, status, organization (super admin). */
export function InsightFilters({
  value,
  onChange,
  showStatus = true,
  extra,
}: {
  value: InsightFilterState;
  onChange: (next: InsightFilterState) => void;
  showStatus?: boolean;
  /** Additional controls rendered in the first row (e.g. reports' "group by"). */
  extra?: React.ReactNode;
}) {
  const { user } = useAuth();
  const uid = useId();
  const set = <K extends keyof InsightFilterState>(key: K, v: InsightFilterState[K]) => onChange({ ...value, [key]: v });
  const dirty = value.from || value.to || value.insuranceType || value.status.length || value.organizationId;
  const rangeInvalid = Boolean(value.from && value.to && value.from > value.to);

  return (
    <Card className="mb-6 p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-end">
        {user?.role === "super_admin" && (
          <div className="col-span-2 sm:col-span-1 lg:w-56">
            <Label htmlFor={`${uid}-org`}>Organization</Label>
            <OrganizationSelect id={`${uid}-org`} value={value.organizationId} onChange={(id) => set("organizationId", id)} />
          </div>
        )}
        <div className="lg:w-40">
          <Label htmlFor={`${uid}-from`}>From</Label>
          <Input id={`${uid}-from`} type="date" value={value.from} max={value.to || undefined} onChange={(e) => set("from", e.target.value)} invalid={rangeInvalid} />
        </div>
        <div className="lg:w-40">
          <Label htmlFor={`${uid}-to`}>To</Label>
          <Input id={`${uid}-to`} type="date" value={value.to} min={value.from || undefined} onChange={(e) => set("to", e.target.value)} invalid={rangeInvalid} />
        </div>
        <div className="lg:w-44">
          <Label htmlFor={`${uid}-type`}>Insurance type</Label>
          <Select id={`${uid}-type`} value={value.insuranceType} onChange={(e) => set("insuranceType", e.target.value as InsuranceType | "")}>
            <option value="">All types</option>
            {INSURANCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {titleCase(t)}
              </option>
            ))}
          </Select>
        </div>
        {extra}
        <div className="col-span-2 flex items-end sm:col-span-1 lg:ml-auto">
          <Button variant="ghost" size="sm" onClick={() => onChange({ ...EMPTY_INSIGHT_FILTERS })} disabled={!dirty}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        </div>
      </div>
      {rangeInvalid && <p className="mt-2 text-xs text-danger">The start date must be before the end date.</p>}
      {showStatus && (
        <div className="mt-3 border-t border-border pt-3">
          <p className="mb-1.5 text-xs font-medium text-muted">Status</p>
          <StatusChips value={value.status} onChange={(s) => set("status", s)} />
        </div>
      )}
    </Card>
  );
}

/** Converts filter state into the API query (drops empty values; omits an invalid date range). */
export function insightQuery(f: InsightFilterState): Record<string, string | string[] | undefined> {
  const invalid = Boolean(f.from && f.to && f.from > f.to);
  return {
    from: invalid ? undefined : f.from || undefined,
    to: invalid ? undefined : f.to || undefined,
    insuranceType: f.insuranceType || undefined,
    status: f.status.length ? f.status : undefined,
    organizationId: f.organizationId || undefined,
  };
}
