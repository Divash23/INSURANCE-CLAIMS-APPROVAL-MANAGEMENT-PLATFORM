"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { claimBlocker, type PolicyRow } from "@/app/(app)/policies/policy";
import { Alert, Button, Card, CardHeader, cn, EmptyState, Field, Input, LoadingBlock, PageHeader } from "@/components/ui";
import { api, ApiError, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { date, money, titleCase } from "@/lib/format";

function NewClaim() {
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? "INR";
  const [policies, setPolicies] = useState<PolicyRow[] | null>(null);
  const [policyId, setPolicyId] = useState(params.get("policyId") ?? "");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; list: string[] } | null>(null);

  useEffect(() => {
    api
      .page<PolicyRow>("/policies", { limit: 100, sortBy: "startDate", sortOrder: "desc" })
      .then((res) => {
        const eligible = res.data.filter((p) => !claimBlocker(p));
        setPolicies(eligible);
        // Preselect from ?policyId= when valid, or the only eligible policy.
        setPolicyId((current) => (eligible.some((p) => p._id === current) ? current : eligible.length === 1 ? eligible[0]._id : ""));
      })
      .catch((err) => {
        setError({ message: errorText(err), list: [] });
        setPolicies([]);
      });
  }, []);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyId) return;
    setBusy(true);
    setError(null);
    try {
      const claim = await api.post<{ _id: string }>("/claims", { policyId, ...(title.trim() ? { title: title.trim() } : {}) });
      router.push(`/claims/${claim._id}/edit`);
    } catch (err) {
      setError({ message: err instanceof ApiError ? err.message : errorText(err), list: err instanceof ApiError && Array.isArray(err.errors) ? err.errors : [] });
      setBusy(false);
    }
  };

  const requested = params.get("policyId");
  const requestedUnavailable = Boolean(requested && policies && !policies.some((p) => p._id === requested));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="File a new claim" description="Choose the policy this claim is for. You can save and come back any time before submitting." />
      {policies === null ? (
        <LoadingBlock label="Loading your policies…" variant="list" rows={3} />
      ) : policies.length === 0 ? (
        <Card>
          <EmptyState
            title="No active policies"
            description={error?.message ?? "You need an active policy to file a claim."}
            action={
              <Link href="/policies" className="text-sm text-primary hover:underline">
                View my policies
              </Link>
            }
          />
        </Card>
      ) : (
        <form onSubmit={start} className="space-y-4">
          {requestedUnavailable && <Alert tone="warning">The selected policy is not active, so it cannot be used for a claim. Pick another one below.</Alert>}
          <Card>
            <CardHeader title="1. Policy" />
            <fieldset className="grid gap-2 p-4 sm:grid-cols-2">
              <legend className="sr-only">Policy</legend>
              {policies.map((p) => (
                <label
                  key={p._id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-md border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ring)]",
                    policyId === p._id ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-2",
                  )}
                >
                  <input type="radio" name="policy" value={p._id} checked={policyId === p._id} onChange={() => setPolicyId(p._id)} className="sr-only" />
                  <ShieldCheck className={cn("mt-0.5 h-5 w-5 shrink-0", policyId === p._id ? "text-primary" : "text-muted")} aria-hidden />
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">{p.productId?.name}</span>
                    <span className="block font-mono text-xs text-muted">{p.policyNumber}</span>
                    <span className="mt-1 block text-xs text-muted">
                      {titleCase(p.productId?.type ?? "other")} · {money(p.sumInsured, currency)} · until {date(p.endDate)}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          </Card>
          <Card>
            <CardHeader title="2. Claim title" description="Optional — helps you recognise the claim later." />
            <div className="p-4">
              <Field htmlFor="claim-title">
                <Input id="claim-title" maxLength={150} placeholder="e.g. Rear bumper damage, 3 Dec" value={title} onChange={(e) => setTitle(e.target.value)} />
              </Field>
            </div>
          </Card>
          {error && (
            <Alert tone="danger" title={error.message}>
              {error.list.length > 0 && (
                <ul className="list-disc pl-4">
                  {error.list.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
            </Alert>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={!policyId} loading={busy}>
              Start claim {!busy && <ArrowRight className="h-4 w-4" />}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function NewClaimPage() {
  return (
    <Suspense fallback={<LoadingBlock variant="list" rows={3} />}>
      <NewClaim />
    </Suspense>
  );
}
