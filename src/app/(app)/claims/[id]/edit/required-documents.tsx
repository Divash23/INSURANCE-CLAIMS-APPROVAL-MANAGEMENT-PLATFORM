"use client";

import { useRef, useState } from "react";
import { CircleCheck, FileText, Upload } from "lucide-react";
import { Badge, Button, Card, CardHeader, cn } from "@/components/ui";
import { ALLOWED_UPLOAD_TYPES, type ClaimDocumentRow, type RequiredDocument } from "./types";

function docState(docs: ClaimDocumentRow[]): { label: string; tone: "success" | "info" | "danger" | "neutral" } | null {
  if (docs.some((d) => d.status === "verified")) return { label: "Verified", tone: "success" };
  if (docs.some((d) => d.status === "pending")) return { label: "Uploaded", tone: "info" };
  if (docs.length) return { label: "Rejected", tone: "danger" };
  return null;
}

/** True once a non-rejected upload exists for the document key (mirrors the server's check). */
export function isDocumentProvided(key: string, documents: ClaimDocumentRow[]): boolean {
  return documents.some((d) => d.docType === key && d.status !== "rejected");
}

function RequiredDocumentRow({ doc, uploads, requested, onUpload }: { doc: RequiredDocument; uploads: ClaimDocumentRow[]; requested: boolean; onUpload: (file: File, key: string) => Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const state = docState(uploads);
  const provided = uploads.some((d) => d.status !== "rejected");
  const inputId = `doc-${doc.key}`;

  const pick = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      await onUpload(file, doc.key);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <li className={cn("px-4 py-3", requested && !provided && "bg-warning-soft/60")}>
      <div className="flex items-start gap-2">
        {provided ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> : <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{doc.label}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {state ? <Badge tone={state.tone}>{state.label}</Badge> : doc.mandatory ? <Badge tone="warning">Required</Badge> : <Badge>Optional</Badge>}
            {requested && <Badge tone="warning">Requested</Badge>}
            {doc.source === "rule" && <Badge tone="violet">Added by policy rules</Badge>}
          </div>
          {uploads.length > 0 && (
            <ul className="mt-2 space-y-0.5">
              {uploads.map((u) => (
                <li key={u._id} className="truncate text-xs">
                  <a href={`/api/documents/${u._id}/download?inline=true`} target="_blank" rel="noreferrer" className={cn("hover:underline", u.status === "rejected" ? "text-muted line-through" : "text-primary")}>
                    {u.originalName}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <input ref={inputRef} id={inputId} type="file" className="sr-only" accept={ALLOWED_UPLOAD_TYPES.join(",")} onChange={(e) => void pick(e.target.files)} />
        <Button type="button" size="sm" variant={provided ? "ghost" : "secondary"} loading={busy} onClick={() => inputRef.current?.click()} aria-label={`Upload ${doc.label}`}>
          {!busy && <Upload className="h-3.5 w-3.5" />} {provided ? "Add" : "Upload"}
        </Button>
      </div>
    </li>
  );
}

export function RequiredDocuments({ required, documents, requestedKeys, onUpload }: { required: RequiredDocument[]; documents: ClaimDocumentRow[]; requestedKeys: string[]; onUpload: (file: File, key: string) => Promise<void> }) {
  const done = required.filter((d) => isDocumentProvided(d.key, documents)).length;
  return (
    <Card>
      <CardHeader title="Supporting documents" description={required.length ? `${done} of ${required.length} provided · PDF, JPG, PNG or WEBP` : "No documents required for this product."} />
      {required.length > 0 && (
        <ul className="divide-y divide-border">
          {required.map((doc) => (
            <RequiredDocumentRow key={doc.key} doc={doc} uploads={documents.filter((d) => d.docType === doc.key)} requested={requestedKeys.includes(doc.key)} onUpload={onUpload} />
          ))}
        </ul>
      )}
    </Card>
  );
}
