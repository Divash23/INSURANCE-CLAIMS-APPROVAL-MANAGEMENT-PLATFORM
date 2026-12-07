"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { MessageSquareWarning, Pencil, Undo2 } from "lucide-react";
import { Alert, Button, Field, Modal, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";
import { dateTime } from "@/lib/format";
import type { ClaimRecord } from "./types";

const linkButton = "inline-flex h-9 items-center gap-1.5 rounded-md px-4 text-sm font-medium";

/** Banner shown to the customer while the claim waits for their response. */
export function InfoRequestBanner({ claim }: { claim: ClaimRecord }) {
  const request = claim.infoRequest;
  if (claim.status !== "info_requested" || !request) return null;
  const docs = request.documents ?? [];
  const labels = new Map(claim.requiredDocuments.map((d) => [d.key, d.label]));
  return (
    <div className="mb-6 rounded-lg border border-warning/40 bg-warning-soft p-4">
      <div className="flex flex-wrap items-start gap-3">
        <MessageSquareWarning className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-medium">More information needed</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-text/90">{request.message}</p>
          {docs.length > 0 && (
            <p className="mt-2 text-sm">
              <span className="font-medium">Documents requested: </span>
              {docs.map((k) => labels.get(k) ?? k.replace(/_/g, " ")).join(", ")}
            </p>
          )}
          <p className="mt-1 text-xs text-muted">
            {request.requestedByName ? `From ${request.requestedByName}` : "Requested"}
            {request.requestedAt && ` · ${dateTime(request.requestedAt)}`}
          </p>
        </div>
        <Link href={`/claims/${claim._id}/edit`} className={`${linkButton} bg-primary text-primary-fg hover:opacity-90`}>
          <Pencil className="h-4 w-4" aria-hidden /> Update claim
        </Link>
      </div>
    </div>
  );
}

/** Header actions for the claim owner: continue a draft, withdraw an open claim. */
export function CustomerActions({ claim, onWithdrawn }: { claim: ClaimRecord; onWithdrawn: () => void }) {
  const toast = useToast();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canWithdraw = !["approved", "rejected", "withdrawn"].includes(claim.status);
  const reasonError = reason.trim().length < 3 ? "Tell us briefly why (at least 3 characters)." : undefined;

  const withdraw = async () => {
    if (reasonError) {
      setError(reasonError);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.post(`/claims/${claim._id}/withdraw`, { reason: reason.trim() });
      toast("Claim withdrawn");
      setOpen(false);
      onWithdrawn();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {claim.status === "draft" && (
        <Link href={`/claims/${claim._id}/edit`} className={`${linkButton} bg-primary text-primary-fg hover:opacity-90`}>
          <Pencil className="h-4 w-4" aria-hidden /> Continue editing
        </Link>
      )}
      {canWithdraw && (
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <Undo2 className="h-4 w-4" /> Withdraw
        </Button>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Withdraw ${claim.claimNumber}?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Keep claim
            </Button>
            <Button variant="danger" onClick={withdraw} loading={busy}>
              Withdraw claim
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">Withdrawing stops processing immediately and cannot be undone. You would need to file a new claim.</p>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Reason" required htmlFor={`${uid}-reason`}>
            <Textarea id={`${uid}-reason`} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} autoFocus />
          </Field>
        </div>
      </Modal>
    </>
  );
}
