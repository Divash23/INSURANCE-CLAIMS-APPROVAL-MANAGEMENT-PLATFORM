"use client";

import { useId, useState } from "react";
import { CheckCircle2, CircleAlert, CircleDashed, Clock, Download, Eye, FileText, MessageSquare, ShieldCheck, ShieldX, XCircle } from "lucide-react";
import { Badge, Button, Card, CardHeader, cn, EmptyState, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";
import { dateTime, ROLE_LABELS, titleCase } from "@/lib/format";
import type { Role } from "@shared/types";
import type { ClaimDocumentRecord, DocumentStatus, RequiredDocument } from "./types";

const DOC_STATUS: Record<DocumentStatus, { label: string; tone: "warning" | "success" | "danger" }> = {
  pending: { label: "Pending review", tone: "warning" },
  verified: { label: "Verified", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function roleLabel(role: string): string {
  return ROLE_LABELS[role as Role] ?? titleCase(role);
}

// ---------- Required documents checklist ----------
function RequiredChecklist({ required, documents }: { required: RequiredDocument[]; documents: ClaimDocumentRecord[] }) {
  if (!required.length) return null;
  return (
    <Card>
      <CardHeader title="Required documents" description="Mandatory documents must be verified before approval stages that require it" />
      <ul className="divide-y divide-border">
        {required.map((r) => {
          const docs = documents.filter((d) => d.docType === r.key);
          const status: DocumentStatus | "missing" = docs.some((d) => d.status === "verified") ? "verified" : docs.some((d) => d.status === "pending") ? "pending" : docs.length ? "rejected" : "missing";
          const Icon = status === "verified" ? CheckCircle2 : status === "pending" ? Clock : status === "rejected" ? XCircle : CircleDashed;
          return (
            <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Icon className={cn("h-4 w-4 shrink-0", status === "verified" && "text-success", status === "pending" && "text-warning", status === "rejected" && "text-danger", status === "missing" && "text-muted")} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{r.label}</span>
                {!r.mandatory && <span className="text-muted"> (optional)</span>}
                <span className="block text-xs text-muted">{r.source === "rule" ? "Requested by a business rule" : r.source === "officer" ? "Requested by a claims officer" : "Required by the product"}</span>
              </span>
              <Badge tone={status === "verified" ? "success" : status === "pending" ? "warning" : status === "rejected" ? "danger" : "neutral"}>
                {status === "missing" ? "Not uploaded" : status === "rejected" ? "Rejected — re-upload" : DOC_STATUS[status].label}
              </Badge>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ---------- One document ----------
function DocumentItem({ doc, label, canVerify, onChanged }: { doc: ClaimDocumentRecord; label: string; canVerify: boolean; onChanged: (doc: ClaimDocumentRecord) => void }) {
  const toast = useToast();
  const uid = useId();
  const [mode, setMode] = useState<"verify" | "reject" | null>(null);
  const [verifyComment, setVerifyComment] = useState("");
  const [showThread, setShowThread] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"verify" | "comment" | null>(null);
  const status = DOC_STATUS[doc.status] ?? DOC_STATUS.pending;

  const verify = async (next: DocumentStatus) => {
    if (next === "rejected" && verifyComment.trim().length < 3) {
      toast("Add a short reason so the customer knows what to fix.", "error");
      return;
    }
    setBusy("verify");
    try {
      const updated = await api.patch<ClaimDocumentRecord>(`/documents/${doc._id}/verify`, { status: next, comment: verifyComment.trim() || undefined });
      onChanged(updated);
      setMode(null);
      setVerifyComment("");
      toast(next === "verified" ? "Document verified" : next === "rejected" ? "Document rejected" : "Document reset to pending");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(null);
    }
  };

  const comment = async () => {
    if (!text.trim()) return;
    setBusy("comment");
    try {
      const updated = await api.post<ClaimDocumentRecord>(`/documents/${doc._id}/comments`, { text: text.trim() });
      onChanged(updated);
      setText("");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-start gap-3">
        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="break-all text-sm font-medium">{doc.originalName}</span>
            <Badge tone={status.tone}>{status.label}</Badge>
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {label} · {fileSize(doc.size)} · {doc.uploadedByName} · {dateTime(doc.createdAt)}
          </p>
          {doc.verifiedByName && doc.status !== "pending" && (
            <p className="mt-0.5 text-xs text-muted">
              {doc.status === "verified" ? "Verified" : "Rejected"} by {doc.verifiedByName}
              {doc.verifiedAt && ` · ${dateTime(doc.verifiedAt)}`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <a href={`/api/documents/${doc._id}/download?inline=true`} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-text">
            <Eye className="h-3.5 w-3.5" aria-hidden /> Preview<span className="sr-only"> {doc.originalName}</span>
          </a>
          <a href={`/api/documents/${doc._id}/download`} className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-text">
            <Download className="h-3.5 w-3.5" aria-hidden /> Download<span className="sr-only"> {doc.originalName}</span>
          </a>
          <Button variant="ghost" size="sm" onClick={() => setShowThread((s) => !s)} aria-expanded={showThread} aria-controls={`${uid}-thread`}>
            <MessageSquare className="h-3.5 w-3.5" /> {doc.comments.length || ""}
            <span className="sr-only">comments</span>
          </Button>
        </div>
      </div>

      {canVerify && (
        <div className="ml-8 mt-2">
          {mode === null ? (
            <div className="flex flex-wrap gap-2">
              {doc.status !== "verified" && (
                <Button size="sm" variant="secondary" onClick={() => setMode("verify")}>
                  <ShieldCheck className="h-3.5 w-3.5 text-success" /> Verify
                </Button>
              )}
              {doc.status !== "rejected" && (
                <Button size="sm" variant="secondary" onClick={() => setMode("reject")}>
                  <ShieldX className="h-3.5 w-3.5 text-danger" /> Reject
                </Button>
              )}
              {doc.status !== "pending" && (
                <Button size="sm" variant="ghost" onClick={() => verify("pending")} loading={busy === "verify"}>
                  Reset to pending
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2 rounded-md border border-border p-3">
              <label htmlFor={`${uid}-vc`} className="block text-xs font-medium">
                {mode === "reject" ? "Reason for rejection (sent to the customer)" : "Comment (optional)"}
              </label>
              <Textarea id={`${uid}-vc`} value={verifyComment} onChange={(e) => setVerifyComment(e.target.value)} maxLength={1000} className="min-h-16" autoFocus />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setMode(null)} disabled={busy === "verify"}>
                  Cancel
                </Button>
                <Button size="sm" variant={mode === "reject" ? "danger" : "success"} onClick={() => verify(mode === "reject" ? "rejected" : "verified")} loading={busy === "verify"}>
                  {mode === "reject" ? "Reject document" : "Mark verified"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {showThread && (
        <div id={`${uid}-thread`} className="ml-8 mt-3 space-y-2">
          {doc.comments.length === 0 ? (
            <p className="text-xs text-muted">No comments yet.</p>
          ) : (
            <ul className="space-y-2">
              {doc.comments.map((c) => (
                <li key={c._id} className="rounded-md bg-surface-2 px-3 py-2 text-xs">
                  <p>
                    <span className="font-medium">{c.name}</span> <span className="text-muted">· {roleLabel(c.role)} · {dateTime(c.at)}</span>
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-text/90">{c.text}</p>
                </li>
              ))}
            </ul>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void comment();
            }}
          >
            <Textarea aria-label={`Comment on ${doc.originalName}`} placeholder="Write a comment…" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} className="min-h-10 text-xs" />
            <Button type="submit" size="sm" disabled={!text.trim()} loading={busy === "comment"}>
              Post
            </Button>
          </form>
        </div>
      )}
    </li>
  );
}

/** Uploaded documents with preview/download, staff verification and per-document comment threads. */
export function DocumentsPanel({ documents, required, canVerify, onDocumentChanged }: { documents: ClaimDocumentRecord[]; required: RequiredDocument[]; canVerify: boolean; onDocumentChanged: (doc: ClaimDocumentRecord) => void }) {
  const labels = new Map(required.map((r) => [r.key, r.label]));
  const pending = documents.filter((d) => d.status === "pending").length;
  return (
    <div className="space-y-6">
      <RequiredChecklist required={required} documents={documents} />
      <Card>
        <CardHeader
          title="Uploaded documents"
          description={`${documents.length} file${documents.length === 1 ? "" : "s"}`}
          actions={
            canVerify && pending > 0 ? (
              <Badge tone="warning">
                <CircleAlert className="h-3 w-3" aria-hidden /> {pending} awaiting verification
              </Badge>
            ) : undefined
          }
        />
        {documents.length === 0 ? (
          <EmptyState title="No documents uploaded" description="Files attached to the claim form or requested later will appear here." />
        ) : (
          <ul className="divide-y divide-border">
            {documents.map((doc) => (
              <DocumentItem key={doc._id} doc={doc} label={labels.get(doc.docType) ?? titleCase(doc.docType)} canVerify={canVerify} onChanged={onDocumentChanged} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
