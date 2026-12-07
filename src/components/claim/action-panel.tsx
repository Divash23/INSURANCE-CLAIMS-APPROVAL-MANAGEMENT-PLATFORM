"use client";

import { useId, useState } from "react";
import { Check, MessageSquareMore, Plus, X } from "lucide-react";
import type { WorkflowStage } from "@shared/types";
import { Alert, Badge, Button, Card, CardHeader, Checkbox, Field, Input, Modal, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, ApiError, errorText } from "@/lib/api";
import { money, ROLE_LABELS } from "@/lib/format";
import type { ClaimDocumentRecord, ClaimRecord } from "./types";

type ActionKind = "approve" | "reject" | "request_info";

const DOC_KEY = /^[a-z][a-z0-9_]*$/;
const toKey = (label: string) =>
  label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+|_+$/g, "");

/** Maps the API's status codes to a sentence that tells the user what to do next. */
function actionError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return `Not allowed: ${error.message}`;
    if (error.status === 409) return `${error.message}. The claim may have changed — refresh and try again.`;
  }
  return errorText(error);
}

function ActionDialog({ kind, claim, stage, documents, onClose, onDone }: { kind: ActionKind; claim: ClaimRecord; stage?: WorkflowStage; documents: ClaimDocumentRecord[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const uid = useId();
  const current = claim.currentStage!;
  const isReview = current.type === "review";
  const cap = claim.maxPayable ?? claim.amountRequested;
  const [comment, setComment] = useState("");
  const [amount, setAmount] = useState("");
  const [docKeys, setDocKeys] = useState<string[]>([]);
  const [customDoc, setCustomDoc] = useState("");
  const [extraDocs, setExtraDocs] = useState<Array<{ key: string; label: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const commentRequired = kind !== "approve";
  const commentError = commentRequired && comment.trim().length < 5 ? (kind === "reject" ? "Give a rejection reason (at least 5 characters)." : "Explain what is needed (at least 5 characters).") : undefined;
  const amountNum = amount === "" ? undefined : Number(amount);
  const amountError = amountNum !== undefined && (!Number.isFinite(amountNum) || amountNum < 0) ? "Enter a positive amount." : amountNum !== undefined && amountNum > cap ? `Cannot exceed the payable limit of ${money(cap, claim.currency)}.` : undefined;
  const invalid = Boolean(commentError || (kind === "approve" && amountError));

  const docChoices = [...claim.requiredDocuments.map((d) => ({ key: d.key, label: d.label })), ...extraDocs];
  const mandatoryUnverified = claim.requiredDocuments.filter((d) => d.mandatory && !documents.some((doc) => doc.docType === d.key && doc.status === "verified"));

  const addCustomDoc = () => {
    const key = toKey(customDoc);
    if (!key || !DOC_KEY.test(key)) return;
    if (!docChoices.some((d) => d.key === key)) setExtraDocs((prev) => [...prev, { key, label: customDoc.trim() }]);
    setDocKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setCustomDoc("");
  };

  const submit = async () => {
    setTouched(true);
    if (invalid) return;
    setBusy(true);
    setError(null);
    try {
      const body =
        kind === "approve"
          ? { action: kind, comment: comment.trim() || undefined, approvedAmount: !isReview ? amountNum : undefined }
          : kind === "reject"
            ? { action: kind, comment: comment.trim() }
            : { action: kind, comment: comment.trim(), documents: docKeys.length ? docKeys : undefined };
      await api.post(`/claims/${claim._id}/actions`, body);
      toast(kind === "approve" ? (isReview ? "Claim forwarded" : "Approval recorded") : kind === "reject" ? "Claim rejected" : "Information requested from the customer");
      onDone();
    } catch (err) {
      const message = actionError(err);
      setError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const title = kind === "approve" ? (isReview ? `Forward ${claim.claimNumber}` : `Approve ${claim.claimNumber}`) : kind === "reject" ? `Reject ${claim.claimNumber}` : "Request more information";
  const confirmLabel = kind === "approve" ? (isReview ? "Forward" : "Approve") : kind === "reject" ? "Reject claim" : "Send request";

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={kind === "reject" ? "danger" : kind === "approve" ? "success" : "primary"} onClick={submit} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {error && <Alert tone="danger">{error}</Alert>}
        {kind === "approve" && current.requiredApprovals > 1 && (
          <Alert tone="info">
            Parallel approval: {current.approvals.length} of {current.requiredApprovals} approvals recorded. The claim moves on once {current.requiredApprovals} different people approve.
          </Alert>
        )}
        {kind === "approve" && stage?.requireVerifiedDocuments && mandatoryUnverified.length > 0 && (
          <Alert tone="warning" title="Unverified mandatory documents">
            This stage requires verified documents: {mandatoryUnverified.map((d) => d.label).join(", ")}. Verify them in the Documents tab first.
          </Alert>
        )}
        {kind === "approve" && isReview && <p className="text-sm text-muted">Forwarding marks your review as complete and routes the claim to the next stage.</p>}
        {kind === "reject" && <p className="text-sm text-muted">Rejection closes the claim. The customer is notified with your reason.</p>}
        {kind === "request_info" && <p className="text-sm text-muted">The claim pauses until the customer responds. Your message is sent to them.</p>}

        {kind === "approve" && !isReview && (
          <Field
            label="Approved amount"
            htmlFor={`${uid}-amount`}
            hint={`Optional. Defaults to the requested amount, capped at ${money(cap, claim.currency)}. Applied when the final approval stage completes.`}
            error={touched ? amountError : undefined}
          >
            <Input id={`${uid}-amount`} type="number" inputMode="decimal" min={0} max={cap} step="any" placeholder={String(Math.min(claim.amountRequested, cap))} value={amount} onChange={(e) => setAmount(e.target.value)} invalid={touched && Boolean(amountError)} />
          </Field>
        )}

        <Field label={kind === "reject" ? "Reason" : kind === "request_info" ? "Message to customer" : "Comment"} required={commentRequired} htmlFor={`${uid}-comment`} error={touched ? commentError : undefined} hint={kind === "approve" ? "Optional — visible in the claim history." : undefined}>
          <Textarea id={`${uid}-comment`} value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} invalid={touched && Boolean(commentError)} autoFocus />
        </Field>

        {kind === "request_info" && (
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Documents to request</legend>
            <p className="mb-2 text-xs text-muted">Selected documents become mandatory on the claim.</p>
            {docChoices.length > 0 ? (
              <div className="space-y-1.5">
                {docChoices.map((d) => (
                  <Checkbox key={d.key} label={d.label} checked={docKeys.includes(d.key)} onChange={(on) => setDocKeys((prev) => (on ? [...prev, d.key] : prev.filter((k) => k !== d.key)))} />
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">No documents are configured yet — add one below.</p>
            )}
            <div className="mt-2 flex gap-2">
              <Input
                aria-label="Other document"
                placeholder="Other document, e.g. Repair invoice"
                value={customDoc}
                onChange={(e) => setCustomDoc(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomDoc();
                  }
                }}
              />
              <Button type="button" variant="secondary" onClick={addCustomDoc} disabled={!toKey(customDoc) || docKeys.length >= 10}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
          </fieldset>
        )}
      </form>
    </Modal>
  );
}

/** Decision panel for the staff member whose role owns the current stage. */
export function ActionPanel({ claim, stage, documents, onDone }: { claim: ClaimRecord; stage?: WorkflowStage; documents: ClaimDocumentRecord[]; onDone: () => void }) {
  const [open, setOpen] = useState<ActionKind | null>(null);
  const current = claim.currentStage;
  if (!current) return null;
  const isReview = current.type === "review";
  const canRequestInfo = stage?.allowRequestInfo ?? true;

  return (
    <Card className="border-primary/40">
      <CardHeader
        title="Your decision"
        description={
          <>
            Stage “{current.name}” · {ROLE_LABELS[current.assigneeRole]}
          </>
        }
        actions={current.requiredApprovals > 1 ? <Badge tone="violet">{`${current.approvals.length}/${current.requiredApprovals} approvals`}</Badge> : undefined}
      />
      <div className="flex flex-wrap gap-2 px-4 py-4">
        <Button variant="success" onClick={() => setOpen("approve")} className="flex-1">
          <Check className="h-4 w-4" /> {isReview ? "Forward" : "Approve"}
        </Button>
        <Button variant="danger" onClick={() => setOpen("reject")} className="flex-1">
          <X className="h-4 w-4" /> Reject
        </Button>
        {canRequestInfo && (
          <Button variant="secondary" onClick={() => setOpen("request_info")} className="w-full">
            <MessageSquareMore className="h-4 w-4" /> Request info
          </Button>
        )}
      </div>
      {open && (
        <ActionDialog
          kind={open}
          claim={claim}
          stage={stage}
          documents={documents}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            onDone();
          }}
        />
      )}
    </Card>
  );
}
