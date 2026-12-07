"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ActionPanel } from "@/components/claim/action-panel";
import { ActivityTimeline } from "@/components/claim/activity-timeline";
import { ClaimDataView } from "@/components/claim/claim-data";
import { ClaimHeader } from "@/components/claim/claim-header";
import { CustomerActions, InfoRequestBanner } from "@/components/claim/customer-actions";
import { DocumentsPanel } from "@/components/claim/documents-panel";
import { RulesPanel } from "@/components/claim/rules-panel";
import type { ClaimDetail } from "@/components/claim/types";
import { WorkflowProgress } from "@/components/claim/workflow-progress";
import { useFetch } from "@/components/dashboard/use-fetch";
import { Alert, EmptyState, LoadingBlock, Tabs } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type TabKey = "details" | "documents" | "activity";

export default function ClaimDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, can } = useAuth();
  const [tab, setTab] = useState<TabKey>("details");
  const [version, setVersion] = useState(0);
  const { data, error, loading, reload } = useFetch(`${id}:${version}`, () => api.get<ClaimDetail | null>(`/claims/${id}`));
  /** Refetch the claim and the activity feed after any mutation. */
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  if (!data && loading) return <LoadingBlock label="Loading claim…" variant="detail" />;
  if (error && !data) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Alert tone="danger" title="Could not load this claim">
          {error}{" "}
          <button className="font-medium underline" onClick={reload}>
            Try again
          </button>
        </Alert>
        <Link href="/claims" className="mt-4 inline-block text-sm text-primary hover:underline">
          Back to claims
        </Link>
      </div>
    );
  }
  if (!data) {
    return <EmptyState title="Claim not available" description="This claim does not exist or has not been submitted yet." action={<Link href="/claims" className="text-sm font-medium text-primary hover:underline">Back to claims</Link>} />;
  }

  const { claim, form, workflow, documents, canAct } = data;
  const isCustomer = user?.role === "customer";
  const stageDef = claim.currentStage ? workflow?.definition.stages[claim.currentStage.index] : undefined;
  const pendingDocs = documents.filter((d) => d.status === "pending").length;

  return (
    <div aria-busy={loading}>
      <ClaimHeader detail={data} backHref="/claims" actions={isCustomer ? <CustomerActions claim={claim} onWithdrawn={refresh} /> : undefined} />

      {isCustomer && <InfoRequestBanner claim={claim} />}
      {!isCustomer && claim.status === "info_requested" && claim.infoRequest && (
        <div className="mb-6">
          <Alert tone="warning" title={`Waiting for the customer${claim.infoRequest.requestedByName ? ` — requested by ${claim.infoRequest.requestedByName}` : ""}`}>
            {claim.infoRequest.message}
          </Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Tabs<TabKey>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "details", label: "Details" },
              { value: "documents", label: `Documents (${documents.length})${!isCustomer && pendingDocs ? ` · ${pendingDocs} to verify` : ""}` },
              { value: "activity", label: "Activity" },
            ]}
          />
          <div role="tabpanel" aria-label={tab}>
            {tab === "details" && <ClaimDataView data={claim.data ?? {}} form={form?.definition ?? null} documents={documents} currency={claim.currency} />}
            {tab === "documents" && <DocumentsPanel documents={documents} required={claim.requiredDocuments} canVerify={!isCustomer && can("documents:verify")} onDocumentChanged={refresh} />}
            {tab === "activity" && <ActivityTimeline claimId={claim._id} refreshKey={version} />}
          </div>
        </div>

        <aside className="min-w-0 space-y-6" aria-label="Claim workflow">
          {canAct && <ActionPanel claim={claim} stage={stageDef} documents={documents} onDone={refresh} />}
          <WorkflowProgress stages={workflow?.definition.stages ?? null} claim={claim} />
          {!isCustomer && <RulesPanel claim={claim} />}
        </aside>
      </div>
    </div>
  );
}
