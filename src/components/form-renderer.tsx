"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Calculator, Check, Paperclip, Plus, Trash2, Upload, X } from "lucide-react";
import { evaluateForm, validateSubmission, type FieldState } from "@shared/form-engine";
import type { FormField, FormSchema, FormSection } from "@shared/types";
import { Alert, Button, cn, Input, Label, Select, Textarea } from "@/components/ui";

/**
 * Renders any FormSchema (JSON) — nothing about a product's form is hardcoded here.
 * Visibility, required state and calculated values all come from the shared form engine,
 * the same code the API uses to validate submissions.
 */

export type FormValue = Record<string, unknown>;

export interface UploadedFile {
  _id: string;
  originalName: string;
}

export interface FormRendererProps {
  schema: FormSchema;
  value: FormValue;
  onChange: (next: FormValue) => void;
  /** Field errors keyed by `field` or `group[0].child` (shape returned by validateSubmission / the API). */
  errors?: Record<string, string>;
  readOnly?: boolean;
  /** Disables inputs without switching to the read-only summary (e.g. while submitting). */
  disabled?: boolean;
  mode?: "stepper" | "all";
  uploadFile?: (file: File, fieldKey: string) => Promise<UploadedFile>;
  /** Display names for already-uploaded document ids. */
  fileNames?: Record<string, string>;
  /** Stepper only: called from the last step once that step validates. */
  onSubmit?: () => void;
  submitLabel?: string;
  submitting?: boolean;
}

const DEFAULT_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const FILE_TYPE_LABELS: Record<string, string> = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WEBP" };

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
function resolveDate(token?: string): string | undefined {
  return token === "today" ? todayIso() : token || undefined;
}
function domId(path: string): string {
  return `ff-${path.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}
/** True when an error key (`field` or `group[0].child`) belongs to a top-level field. */
function errorBelongsTo(errorKey: string, fieldKey: string): boolean {
  return errorKey === fieldKey || errorKey.startsWith(`${fieldKey}[`);
}
function sectionErrors(section: FormSection, errors: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => section.fields.some((f) => errorBelongsTo(k, f.key))));
}
function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}
function asItems(value: unknown): FormValue[] {
  return Array.isArray(value) ? value.map((v) => (v && typeof v === "object" ? (v as FormValue) : {})) : [];
}
function formatNumber(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—";
}

interface RenderCtx {
  fieldState: Record<string, FieldState>;
  computed: FormValue;
  errorFor: (path: string) => string | undefined;
  uploadFile?: FormRendererProps["uploadFile"];
  fileNames: Record<string, string>;
  rememberFile: (file: UploadedFile) => void;
  disabled?: boolean;
}

// ---------------------------------------------------------------------------
// Field chrome
// ---------------------------------------------------------------------------

function FieldShell({ id, field, required, error, fieldset, hideLabel, children }: { id: string; field: FormField; required: boolean; error?: string; fieldset?: boolean; hideLabel?: boolean; children: React.ReactNode }) {
  const footer = (
    <>
      {field.helpText && (
        <p id={`${id}-help`} className="mt-1 text-xs text-muted">
          {field.helpText}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
  if (fieldset) {
    return (
      <fieldset aria-describedby={describedBy(id, field, error)} aria-invalid={error ? true : undefined}>
        <legend className="mb-1.5 text-sm font-medium text-text">
          {field.label}
          {required && <span className="ml-0.5 text-danger">*</span>}
        </legend>
        {children}
        {footer}
      </fieldset>
    );
  }
  return (
    <div>
      {!hideLabel && (
        <Label htmlFor={id} required={required}>
          {field.label}
        </Label>
      )}
      {children}
      {footer}
    </div>
  );
}

function describedBy(id: string, field: FormField, error?: string): string | undefined {
  const ids = [field.helpText ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

interface ControlProps {
  field: FormField;
  path: string;
  value: unknown;
  onChange: (value: unknown) => void;
  required: boolean;
  computed: unknown;
  ctx: RenderCtx;
}

function FieldControl({ field, path, value, onChange, required, computed, ctx }: ControlProps) {
  const id = domId(path);
  const error = ctx.errorFor(path);
  const aria = { id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy(id, field, error), "aria-required": required || undefined, disabled: ctx.disabled };
  const v = field.validation ?? {};

  switch (field.type) {
    case "textarea":
      return (
        <FieldShell id={id} field={field} required={required} error={error}>
          <Textarea {...aria} invalid={Boolean(error)} placeholder={field.placeholder} maxLength={v.maxLength} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} />
        </FieldShell>
      );
    case "number":
      return (
        <FieldShell id={id} field={field} required={required} error={error}>
          <Input
            {...aria}
            type="number"
            inputMode={v.integer ? "numeric" : "decimal"}
            invalid={Boolean(error)}
            placeholder={field.placeholder}
            min={v.min}
            max={v.max}
            step={v.integer ? 1 : "any"}
            value={typeof value === "number" || typeof value === "string" ? String(value) : ""}
            onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          />
        </FieldShell>
      );
    case "date":
      return (
        <FieldShell id={id} field={field} required={required} error={error}>
          <Input {...aria} type="date" invalid={Boolean(error)} min={resolveDate(v.minDate)} max={resolveDate(v.maxDate)} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || undefined)} />
        </FieldShell>
      );
    case "select":
      return (
        <FieldShell id={id} field={field} required={required} error={error}>
          <Select {...aria} invalid={Boolean(error)} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || undefined)}>
            <option value="">{field.placeholder || "Select…"}</option>
            {(field.options ?? []).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FieldShell>
      );
    case "radio":
      return (
        <FieldShell id={id} field={field} required={required} error={error} fieldset>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-required={required || undefined}>
            {(field.options ?? []).map((o, i) => (
              <label key={o.value} className={cn("flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition", value === o.value ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-surface-2", ctx.disabled && "cursor-not-allowed opacity-60")}>
                <input id={i === 0 ? id : undefined} type="radio" name={id} className="h-4 w-4 accent-[var(--primary)]" value={o.value} checked={value === o.value} disabled={ctx.disabled} onChange={() => onChange(o.value)} />
                {o.label}
              </label>
            ))}
          </div>
        </FieldShell>
      );
    case "checkbox": {
      if (!field.options?.length) {
        return (
          <FieldShell id={id} field={field} required={required} error={error} hideLabel>
            <label htmlFor={id} className="flex cursor-pointer items-start gap-2 text-sm">
              <input {...aria} type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--primary)]" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
              <span className="font-medium">
                {field.label}
                {required && <span className="ml-0.5 text-danger">*</span>}
              </span>
            </label>
          </FieldShell>
        );
      }
      const selected = asStringArray(value);
      return (
        <FieldShell id={id} field={field} required={required} error={error} fieldset>
          <div className="grid gap-2 sm:grid-cols-2">
            {field.options.map((o, i) => (
              <label key={o.value} className="flex cursor-pointer items-start gap-2 text-sm">
                <input
                  id={i === 0 ? id : undefined}
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                  checked={selected.includes(o.value)}
                  disabled={ctx.disabled}
                  onChange={(e) => {
                    const next = e.target.checked ? [...selected, o.value] : selected.filter((s) => s !== o.value);
                    onChange(next.length ? next : undefined);
                  }}
                />
                {o.label}
              </label>
            ))}
          </div>
        </FieldShell>
      );
    }
    case "file":
      return (
        <FieldShell id={id} field={field} required={required} error={error}>
          <FileControl id={id} field={field} value={value} onChange={onChange} ctx={ctx} invalid={Boolean(error)} />
        </FieldShell>
      );
    case "calculated":
      return (
        <FieldShell id={id} field={field} required={false} error={error}>
          <output id={id} aria-live="polite" className="flex h-9 items-center gap-2 rounded-md border border-dashed border-border bg-surface-2 px-3 text-sm font-medium tabular">
            <Calculator className="h-4 w-4 text-muted" aria-hidden />
            {formatNumber(computed)}
            <span className="ml-auto text-xs font-normal text-muted">Calculated</span>
          </output>
        </FieldShell>
      );
    default:
      return (
        <FieldShell id={id} field={field} required={required} error={error}>
          <Input {...aria} type="text" invalid={Boolean(error)} placeholder={field.placeholder} maxLength={v.maxLength} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} />
        </FieldShell>
      );
  }
}

function FileControl({ id, field, value, onChange, ctx, invalid }: { id: string; field: FormField; value: unknown; onChange: (v: unknown) => void; ctx: RenderCtx; invalid: boolean }) {
  const ids = asStringArray(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const v = field.validation ?? {};
  const allowed = v.allowedFileTypes?.length ? v.allowedFileTypes : DEFAULT_FILE_TYPES;
  const remaining = v.maxFiles === undefined ? Infinity : Math.max(0, v.maxFiles - ids.length);
  const canUpload = Boolean(ctx.uploadFile) && !ctx.disabled && remaining > 0;

  const pick = async (list: FileList | null) => {
    if (!list?.length || !ctx.uploadFile) return;
    setProblem("");
    const files = Array.from(list).slice(0, remaining === Infinity ? undefined : remaining);
    const uploaded: string[] = [];
    setBusy(true);
    try {
      for (const file of files) {
        if (!allowed.includes(file.type)) throw new Error(`${file.name}: only ${allowed.map((t) => FILE_TYPE_LABELS[t] ?? t).join(", ")} allowed`);
        if (v.maxFileSizeMB && file.size > v.maxFileSizeMB * 1024 * 1024) throw new Error(`${file.name} is larger than ${v.maxFileSizeMB} MB`);
        const doc = await ctx.uploadFile(file, field.key);
        ctx.rememberFile(doc);
        uploaded.push(doc._id);
      }
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      if (uploaded.length) onChange([...ids, ...uploaded]);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className={cn("rounded-md border border-dashed p-3", invalid ? "border-danger" : "border-border")}>
      {ids.length > 0 && (
        <ul className="mb-2 space-y-1">
          {ids.map((docId) => (
            <li key={docId} className="flex items-center gap-2 rounded bg-surface-2 px-2 py-1.5 text-sm">
              <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{ctx.fileNames[docId] ?? "Uploaded file"}</span>
              {!ctx.disabled && (
                <button type="button" className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Remove ${ctx.fileNames[docId] ?? "file"}`} onClick={() => onChange(ids.length > 1 ? ids.filter((x) => x !== docId) : undefined)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input ref={inputRef} id={id} type="file" className="sr-only" accept={allowed.join(",")} multiple={remaining > 1} disabled={!canUpload || busy} onChange={(e) => void pick(e.target.files)} />
        <Button type="button" size="sm" variant="secondary" disabled={!canUpload} loading={busy} onClick={() => inputRef.current?.click()}>
          {!busy && <Upload className="h-3.5 w-3.5" />} {busy ? "Uploading…" : ids.length ? "Add file" : "Upload file"}
        </Button>
        <span className="text-xs text-muted">
          {allowed.map((t) => FILE_TYPE_LABELS[t] ?? t).join(", ")}
          {v.maxFileSizeMB ? ` · max ${v.maxFileSizeMB} MB` : ""}
          {v.maxFiles ? ` · up to ${v.maxFiles} file${v.maxFiles > 1 ? "s" : ""}` : ""}
        </span>
      </div>
      {!ctx.uploadFile && <p className="mt-2 text-xs text-muted">File uploads are disabled here.</p>}
      {problem && (
        <p className="mt-2 text-xs text-danger" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Repeatable groups
// ---------------------------------------------------------------------------

function GroupField({ field, value, onChange, ctx }: { field: FormField; value: unknown; onChange: (v: unknown, paths: string[]) => void; ctx: RenderCtx }) {
  const items = asItems(value);
  const computedItems = asItems(ctx.computed[field.key]);
  const state = ctx.fieldState[field.key];
  const error = ctx.errorFor(field.key);
  const min = field.minItems ?? 0;
  const canAdd = !ctx.disabled && (field.maxItems === undefined || items.length < field.maxItems);
  const id = domId(field.key);

  return (
    <fieldset aria-describedby={describedBy(id, field, error)} className={cn("rounded-lg border p-3 sm:p-4", error ? "border-danger" : "border-border")}>
      <legend className="px-1 text-sm font-medium">
        {field.label}
        {state?.required && <span className="ml-0.5 text-danger">*</span>}
      </legend>
      {field.helpText && (
        <p id={`${id}-help`} className="mb-3 text-xs text-muted">
          {field.helpText}
        </p>
      )}
      {items.length === 0 && <p className="mb-3 text-sm text-muted">No entries yet.</p>}
      <div className="space-y-3">
        {items.map((item, i) => (
          <div key={i} className="rounded-md bg-surface-2/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">
                {field.label} #{i + 1}
              </span>
              <Button type="button" size="sm" variant="ghost" disabled={ctx.disabled || items.length <= min} onClick={() => onChange(items.filter((_, j) => j !== i), [field.key])} aria-label={`Remove ${field.label} ${i + 1}`}>
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {(field.fields ?? []).map((child) => {
                const path = `${field.key}[${i}].${child.key}`;
                const childState = ctx.fieldState[path];
                if (!childState?.visible) return null;
                return (
                  <div key={child.id} className={cn(["textarea", "file", "checkbox", "radio"].includes(child.type) && "sm:col-span-2")}>
                    <FieldControl
                      field={child}
                      path={path}
                      value={item[child.key]}
                      required={childState.required}
                      computed={computedItems[i]?.[child.key]}
                      ctx={ctx}
                      onChange={(v) => onChange(items.map((it, j) => (j === i ? { ...it, [child.key]: v } : it)), [path, field.key])}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={!canAdd} onClick={() => onChange([...items, {}], [field.key])}>
          <Plus className="h-3.5 w-3.5" /> Add {field.label.toLowerCase()}
        </Button>
        {(field.minItems !== undefined || field.maxItems !== undefined) && (
          <span className="text-xs text-muted">
            {field.minItems !== undefined && `min ${field.minItems}`}
            {field.minItems !== undefined && field.maxItems !== undefined && " · "}
            {field.maxItems !== undefined && `max ${field.maxItems}`}
          </span>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function SectionFields({ section, value, setField, ctx }: { section: FormSection; value: FormValue; setField: (key: string, v: unknown, paths: string[]) => void; ctx: RenderCtx }) {
  return (
    <div className="space-y-5">
      {section.fields.map((field) => {
        const state = ctx.fieldState[field.key];
        if (!state?.visible) return null;
        if (field.type === "group") return <GroupField key={field.id} field={field} value={value[field.key]} ctx={ctx} onChange={(v, paths) => setField(field.key, v, paths)} />;
        return <FieldControl key={field.id} field={field} path={field.key} value={value[field.key]} required={state.required} computed={ctx.computed[field.key]} ctx={ctx} onChange={(v) => setField(field.key, v, [field.key])} />;
      })}
    </div>
  );
}

function SectionHeading({ section }: { section: FormSection }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold">{section.title}</h2>
      {section.description && <p className="mt-0.5 text-sm text-muted">{section.description}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Read-only answers
// ---------------------------------------------------------------------------

function Answer({ field, value, fileNames }: { field: FormField; value: unknown; fileNames: Record<string, string> }): React.ReactNode {
  if (field.type === "checkbox" && !field.options?.length) return value === true ? "Yes" : "No";
  if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) return <span className="text-muted">—</span>;
  const optionLabel = (v: string) => field.options?.find((o) => o.value === v)?.label ?? v;
  switch (field.type) {
    case "number":
    case "calculated":
      return <span className="tabular">{formatNumber(typeof value === "string" ? Number(value) : value)}</span>;
    case "date":
      return typeof value === "string" ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : String(value);
    case "select":
    case "radio":
      return optionLabel(String(value));
    case "checkbox":
      return asStringArray(value).map(optionLabel).join(", ");
    case "file":
      return (
        <ul className="space-y-0.5">
          {asStringArray(value).map((docId) => (
            <li key={docId}>
              <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`/api/documents/${docId}/download?inline=true`} target="_blank" rel="noreferrer">
                <Paperclip className="h-3.5 w-3.5" aria-hidden /> {fileNames[docId] ?? "Attachment"}
              </a>
            </li>
          ))}
        </ul>
      );
    default:
      return <span className="whitespace-pre-wrap break-words">{String(value)}</span>;
  }
}

function ReadOnlyForm({ schema, data, fieldState, visibleSections, fileNames }: { schema: FormSchema; data: FormValue; fieldState: Record<string, FieldState>; visibleSections: string[]; fileNames: Record<string, string> }) {
  const sections = schema.sections.filter((s) => visibleSections.includes(s.id));
  if (!sections.length) return <p className="text-sm text-muted">No answers yet.</p>;
  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <section key={section.id} aria-labelledby={`ro-${section.id}`}>
          <h3 id={`ro-${section.id}`} className="mb-2 text-sm font-semibold">
            {section.title}
          </h3>
          <dl className="divide-y divide-border rounded-md border border-border">
            {section.fields
              .filter((f) => fieldState[f.key]?.visible)
              .map((field) => (
                <div key={field.id} className="grid gap-1 px-3 py-2.5 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                  <dt className="text-muted">{field.label}</dt>
                  <dd className="min-w-0">
                    {field.type === "group" ? (
                      asItems(data[field.key]).length ? (
                        <ol className="space-y-2">
                          {asItems(data[field.key]).map((item, i) => (
                            <li key={i} className="rounded bg-surface-2 px-2 py-1.5">
                              <p className="mb-1 text-xs font-medium text-muted">#{i + 1}</p>
                              <dl className="space-y-0.5">
                                {(field.fields ?? [])
                                  .filter((c) => fieldState[`${field.key}[${i}].${c.key}`]?.visible)
                                  .map((c) => (
                                    <div key={c.id} className="flex flex-wrap gap-x-2">
                                      <dt className="text-muted">{c.label}:</dt>
                                      <dd>
                                        <Answer field={c} value={item[c.key]} fileNames={fileNames} />
                                      </dd>
                                    </div>
                                  ))}
                              </dl>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <span className="text-muted">—</span>
                      )
                    ) : (
                      <Answer field={field} value={data[field.key]} fileNames={fileNames} />
                    )}
                  </dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stepper header
// ---------------------------------------------------------------------------

function StepIndicator({ sections, current, onSelect }: { sections: FormSection[]; current: number; onSelect: (i: number) => void }) {
  return (
    <nav aria-label="Form progress" className="mb-5">
      <p className="mb-2 text-xs font-medium text-muted sm:hidden">
        Step {current + 1} of {sections.length}
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-surface-2 sm:hidden" aria-hidden>
        <div className="h-full bg-primary transition-all" style={{ width: `${((current + 1) / sections.length) * 100}%` }} />
      </div>
      <ol className="hidden flex-wrap items-center gap-2 sm:flex">
        {sections.map((s, i) => {
          const done = i < current;
          return (
            <li key={s.id} className="flex items-center gap-2">
              <button
                type="button"
                disabled={i > current}
                onClick={() => onSelect(i)}
                aria-current={i === current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition",
                  i === current && "border-primary bg-primary-soft text-primary",
                  done && "border-border text-text hover:bg-surface-2",
                  i > current && "cursor-default border-border text-muted",
                )}
              >
                <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[11px]", i === current ? "bg-primary text-primary-fg" : done ? "bg-success text-on-solid" : "bg-surface-2")}>
                  {done ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
                </span>
                {s.title}
              </button>
              {i < sections.length - 1 && <span className="h-px w-4 bg-border" aria-hidden />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------

export function FormRenderer({ schema, value, onChange, errors, readOnly, disabled, mode = "stepper", uploadFile, fileNames, onSubmit, submitLabel = "Submit", submitting }: FormRendererProps) {
  const evaluated = useMemo(() => evaluateForm(schema, value), [schema, value]);
  const [knownNames, setKnownNames] = useState<Record<string, string>>({});
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [step, setStep] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  const sections = useMemo(() => schema.sections.filter((s) => evaluated.visibleSections.includes(s.id)), [schema, evaluated.visibleSections]);
  const current = Math.min(step, Math.max(0, sections.length - 1));
  const names = useMemo(() => ({ ...knownNames, ...fileNames }), [knownNames, fileNames]);

  // New errors from the parent (e.g. a 422 from the server): show them all and jump to the first failing step.
  useEffect(() => {
    setDismissed(new Set());
    if (!errors || !Object.keys(errors).length) return;
    const index = sections.findIndex((s) => Object.keys(sectionErrors(s, errors)).length > 0);
    if (index >= 0) setStep(index);
  }, [errors]);

  const allErrors = { ...(errors ?? {}), ...stepErrors };
  const ctx: RenderCtx = {
    fieldState: evaluated.fieldState,
    computed: evaluated.data,
    errorFor: (path) => (dismissed.has(path) ? undefined : allErrors[path]),
    uploadFile,
    fileNames: names,
    rememberFile: (f) => setKnownNames((prev) => ({ ...prev, [f._id]: f.originalName })),
    disabled: disabled || submitting,
  };

  const setField = (key: string, next: unknown, paths: string[]) => {
    const copy = { ...value };
    if (next === undefined) delete copy[key];
    else copy[key] = next;
    onChange(copy);
    setDismissed((prev) => new Set([...prev, ...paths]));
    setStepErrors((prev) => {
      if (!paths.some((p) => p in prev)) return prev;
      const rest = { ...prev };
      paths.forEach((p) => delete rest[p]);
      return rest;
    });
  };

  if (readOnly) return <ReadOnlyForm schema={schema} data={evaluated.data} fieldState={evaluated.fieldState} visibleSections={evaluated.visibleSections} fileNames={names} />;

  if (!sections.length) return <Alert tone="info">This form has no visible fields yet.</Alert>;

  if (mode === "all") {
    return (
      <div className="space-y-8">
        {sections.map((section) => (
          <section key={section.id}>
            <SectionHeading section={section} />
            <SectionFields section={section} value={value} setField={setField} ctx={ctx} />
          </section>
        ))}
      </div>
    );
  }

  const section = sections[current];
  const isLast = current === sections.length - 1;

  const validateStep = (): boolean => {
    const found = sectionErrors(section, validateSubmission(schema, value).errors);
    setStepErrors(found);
    const keys = Object.keys(found);
    if (!keys.length) return true;
    setDismissed((prev) => new Set([...prev].filter((p) => !keys.includes(p))));
    requestAnimationFrame(() => document.getElementById(domId(keys[0]))?.focus());
    return false;
  };

  const goTo = (index: number) => {
    setStep(index);
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const next = () => {
    if (!validateStep()) return;
    if (isLast) onSubmit?.();
    else goTo(current + 1);
  };

  const stepErrorCount = Object.keys(stepErrors).length;

  return (
    <div ref={topRef} className="scroll-mt-20">
      {sections.length > 1 && <StepIndicator sections={sections} current={current} onSelect={goTo} />}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
      >
        <SectionHeading section={section} />
        {stepErrorCount > 0 && (
          <div className="mb-4">
            <Alert tone="danger" title={`Please fix ${stepErrorCount} field${stepErrorCount > 1 ? "s" : ""} before continuing`} />
          </div>
        )}
        <SectionFields section={section} value={value} setField={setField} ctx={ctx} />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <Button type="button" variant="secondary" disabled={current === 0 || submitting} onClick={() => goTo(current - 1)}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
          {isLast ? (
            onSubmit ? (
              <Button type="submit" loading={submitting} disabled={disabled}>
                {!submitting && <Check className="h-4 w-4" />} {submitLabel}
              </Button>
            ) : (
              <span className="text-xs text-muted">Last step</span>
            )
          ) : (
            <Button type="submit" disabled={disabled || submitting}>
              Next <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
