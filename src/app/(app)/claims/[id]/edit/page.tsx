"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Check, CloudOff, Loader2, MessageSquareWarning } from "lucide-react";
import { validateSubmission } from "@shared/form-engine";
import { useUnsavedWarning } from "@/components/form-builder/use-unsaved-warning";
import { FormRenderer, type FormValue, type UploadedFile } from "@/components/form-renderer";
import { Alert, Badge, Card, EmptyState, LoadingBlock, StatusBadge } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, ApiError, errorText } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { isDocumentProvided, RequiredDocuments } from "./required-documents";
import { ALLOWED_UPLOAD_TYPES, type ClaimDetailResponse, type ClaimDocumentRow, EDITABLE_STATUSES } from "./types";
import { type SaveStatus, useAutosave } from "./use-autosave";

function SaveIndicator({ status, savedAt, error, onRetry }: { status: SaveStatus; savedAt: Date | null; error: string; onRetry: () => void }) {
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-danger" role="status">
        <CloudOff className="h-3.5 w-3.5" aria-hidden /> Not saved{error ? `: ${error}` : ""}
        <button type="button" onClick={onRetry} className="font-medium underline">
          Retry
        </button>
      </span>
    );
  }
  const text = status === "saving" ? "Saving…" : status === "pending" ? "Unsaved changes" : savedAt ? `Saved ${savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Draft saved";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status" aria-live="polite">
      {status === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : status === "pending" ? null : <Check className="h-3.5 w-3.5 text-success" aria-hidden />}
      {text}
    </span>
  );
}

interface SubmitProblem {
  message: string;
  list: string[];
}

export default function EditClaimPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [detail, setDetail] = useState<ClaimDetailResponse | undefined>(undefined);
  const [loadError, setLoadError] = useState("");
  const [value, setValue] = useState<FormValue>({});
  const [documents, setDocuments] = useState<ClaimDocumentRow[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>();
  const [problem, setProblem] = useState<SubmitProblem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const problemRef = useRef<HTMLDivElement>(null);
  const autosave = useAutosave(id);

  useUnsavedWarning(autosave.hasPending);

  useEffect(() => {
    let active = true;
    api
      .get<ClaimDetailResponse>(`/claims/${id}`)
      .then((res) => {
        if (!active) return;
        if (res && !EDITABLE_STATUSES.includes(res.claim.status)) {
          router.replace(`/claims/${id}`);
          return;
        }
        setDetail(res);
        if (res) {
          setValue(res.claim.data ?? {});
          setDocuments(res.documents);
        }
      })
      .catch((err) => active && setLoadError(errorText(err)));
    return () => {
      active = false;
    };
  }, [id, router]);

  const fileNames = useMemo(() => Object.fromEntries(documents.map((d) => [d._id, d.originalName])), [documents]);

  const onChange = (next: FormValue) => {
    setValue(next);
    autosave.schedule(next);
  };

  const upload = useCallback(
    async (file: File, docType: string, fieldKey?: string): Promise<ClaimDocumentRow> => {
      if (!ALLOWED_UPLOAD_TYPES.includes(file.type)) throw new Error(`${file.name}: only PDF, JPG, PNG or WEBP files are allowed`);
      const body = new FormData();
      body.append("docType", docType);
      if (fieldKey) body.append("fieldKey", fieldKey);
      body.append("file", file);
      const doc = await api.upload<ClaimDocumentRow>(`/claims/${id}/documents`, body);
      setDocuments((prev) => [doc, ...prev]);
      return doc;
    },
    [id],
  );

  // Form file fields: errors surface inside the field itself.
  const uploadFormFile = useCallback(
    async (file: File, fieldKey: string): Promise<UploadedFile> => {
      try {
        return await upload(file, fieldKey, fieldKey);
      } catch (err) {
        throw new Error(errorText(err));
      }
    },
    [upload],
  );

  // Required documents panel: errors surface as a toast.
  const uploadRequiredDoc = async (file: File, key: string) => {
    try {
      const doc = await upload(file, key);
      toast(`${doc.originalName} uploaded`, "success");
    } catch (err) {
      toast(errorText(err), "error");
    }
  };

  const showProblem = (p: SubmitProblem) => {
    setProblem(p);
    requestAnimationFrame(() => problemRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const submit = async () => {
    if (!detail?.form) return;
    setProblem(null);
    const check = validateSubmission(detail.form.definition, value);
    if (!check.valid) {
      setFieldErrors(check.errors);
      showProblem({ message: "Some answers need attention", list: [] });
      return;
    }
    const missing = detail.claim.requiredDocuments.filter((d) => d.mandatory && d.source === "product" && !isDocumentProvided(d.key, documents));
    if (missing.length) {
      showProblem({ message: "Upload the required documents before submitting", list: missing.map((d) => d.label) });
      return;
    }
    setSubmitting(true);
    try {
      await autosave.flush();
      await api.post(`/claims/${id}/submit`, { data: value });
      toast(detail.claim.status === "info_requested" ? "Information sent to the claims team" : "Claim submitted", "success");
      router.push(`/claims/${id}`);
    } catch (err) {
      if (err instanceof ApiError && err.errors && !Array.isArray(err.errors)) {
        setFieldErrors(err.errors);
        showProblem({ message: err.message, list: [] });
      } else {
        showProblem({ message: err instanceof ApiError ? err.message : errorText(err), list: err instanceof ApiError && Array.isArray(err.errors) ? err.errors : [] });
      }
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <EmptyState
        title="Could not load this claim"
        description={loadError}
        action={
          <Link href="/claims" className="text-sm text-primary hover:underline">
            Back to claims
          </Link>
        }
      />
    );
  }
  if (detail === undefined) return <LoadingBlock label="Loading claim…" variant="form" />;
  if (detail === null || !detail.form) {
    return <EmptyState title="This claim cannot be edited" description={detail ? "The claim form version could not be found." : "Claim not found."} />;
  }

  const { claim, form } = detail;
  const infoRequested = claim.status === "info_requested";

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/claims/${id}`} className="mb-1 inline-flex items-center gap-1 text-xs text-muted hover:text-text">
            <ArrowLeft className="h-3.5 w-3.5" /> Claim {claim.claimNumber}
          </Link>
          <h1 className="truncate text-xl font-semibold tracking-tight">{claim.title || `${claim.product.name} claim`}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <StatusBadge status={claim.status} />
            <Badge tone="primary" className="font-mono">
              Form v{form.version}
            </Badge>
            <span>
              {claim.product.name} · Policy <span className="font-mono">{claim.policyNumber}</span>
            </span>
          </div>
        </div>
        <SaveIndicator status={autosave.status} savedAt={autosave.savedAt} error={autosave.error} onRetry={() => void autosave.flush()} />
      </div>

      {infoRequested && claim.infoRequest && (
        <div className="mb-5 flex gap-3 rounded-lg border border-warning/40 bg-warning-soft p-4" role="alert">
          <MessageSquareWarning className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold">The claims team needs more information</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{claim.infoRequest.message}</p>
            <p className="mt-2 text-xs text-muted">
              {claim.infoRequest.requestedByName ? `${claim.infoRequest.requestedByName} · ` : ""}
              {dateTime(claim.infoRequest.requestedAt)} — update your answers or documents, then resubmit on the last step.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {problem && (
            <div ref={problemRef}>
              <Alert tone="danger" title={problem.message}>
                {problem.list.length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {problem.list.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </Alert>
            </div>
          )}
          <Card className="p-4 sm:p-6">
            <FormRenderer
              schema={form.definition}
              value={value}
              onChange={onChange}
              errors={fieldErrors}
              mode="stepper"
              uploadFile={uploadFormFile}
              fileNames={fileNames}
              onSubmit={() => void submit()}
              submitLabel={infoRequested ? "Resubmit claim" : "Submit claim"}
              submitting={submitting}
            />
          </Card>
          <p className="text-xs text-muted">Your answers are saved automatically. You are filling version {form.version} of this form; later changes to the form will not affect this claim.</p>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-[4.5rem] lg:self-start">
          <RequiredDocuments required={claim.requiredDocuments} documents={documents} requestedKeys={claim.infoRequest?.documents ?? []} onUpload={uploadRequiredDoc} />
        </aside>
      </div>
    </div>
  );
}
