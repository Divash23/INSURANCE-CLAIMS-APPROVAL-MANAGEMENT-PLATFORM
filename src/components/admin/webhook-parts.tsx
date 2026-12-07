"use client";

import { useEffect, useId, useState } from "react";
import { Check, ChevronRight, Copy } from "lucide-react";
import { Alert, Badge, Button, Field, Input, Modal, Td, cn } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { dateTime } from "@/lib/format";

export const WEBHOOK_EVENTS = ["claim.submitted", "claim.approved", "claim.rejected", "claim.info_requested", "claim.escalated"] as const;

export interface WebhookRow {
  _id: string;
  url: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
}

export interface DeliveryRow {
  _id: string;
  webhookId: string;
  event: string;
  payload: unknown;
  signature: string;
  status: "simulated" | "delivered" | "failed";
  createdAt: string;
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard unavailable — value is still selectable */
        }
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : label}
    </Button>
  );
}

export function CreateWebhookModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (secret: string) => void }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>([...WEBHOOK_EVENTS]);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUrl("");
      setEvents([...WEBHOOK_EVENTS]);
      setSubmitted(false);
      setError(null);
    }
  }, [open]);

  let urlError: string | undefined;
  try {
    const parsed = new URL(url.trim());
    if (!/^https?:$/.test(parsed.protocol)) urlError = "Use an http(s) URL";
  } catch {
    urlError = "Enter a full URL, e.g. https://example.com/hooks/claims";
  }
  const eventsError = events.length === 0 ? "Select at least one event" : undefined;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (urlError || eventsError) return;
    setSaving(true);
    setError(null);
    try {
      const hook = await api.post<WebhookRow & { secret: string }>("/webhooks", { url: url.trim(), events });
      onCreated(hook.secret);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add webhook endpoint"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>
            Add endpoint
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Endpoint URL" required htmlFor={`${id}-url`} error={submitted ? urlError : undefined}>
          <Input id={`${id}-url`} type="url" placeholder="https://example.com/hooks/claims" value={url} invalid={submitted && Boolean(urlError)} onChange={(e) => setUrl(e.target.value)} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Events</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {WEBHOOK_EVENTS.map((ev) => (
              <label key={ev} className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--primary)]"
                  checked={events.includes(ev)}
                  onChange={(e) => setEvents((cur) => (e.target.checked ? [...cur, ev] : cur.filter((x) => x !== ev)))}
                />
                <span className="font-mono text-xs">{ev}</span>
              </label>
            ))}
          </div>
          {submitted && eventsError && <p className="mt-1 text-xs text-danger">{eventsError}</p>}
        </fieldset>
      </form>
    </Modal>
  );
}

export function DeliveryTableRow({ delivery, hookUrl, expanded, onToggle }: { delivery: DeliveryRow; hookUrl?: string; expanded: boolean; onToggle: () => void }) {
  const detailId = `delivery-${delivery._id}`;
  return (
    <>
      <tr className={cn("align-top", expanded && "bg-surface-2/60")}>
        <Td className="w-8 pr-0">
          <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={detailId} aria-label={expanded ? "Hide payload" : "Show payload"} className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text">
            <ChevronRight className={cn("h-4 w-4 transition", expanded && "rotate-90")} />
          </button>
        </Td>
        <Td className="whitespace-nowrap text-muted">{dateTime(delivery.createdAt)}</Td>
        <Td>
          <span className="font-mono text-xs">{delivery.event}</span>
          {hookUrl && <p className="max-w-56 truncate text-xs text-muted">{hookUrl}</p>}
        </Td>
        <Td>
          <Badge tone={delivery.status === "failed" ? "danger" : delivery.status === "delivered" ? "success" : "info"}>{delivery.status}</Badge>
        </Td>
        <Td>
          <code className="block max-w-[16rem] truncate font-mono text-xs text-muted" title={delivery.signature}>
            {delivery.signature}
          </code>
        </Td>
      </tr>
      {expanded && (
        <tr id={detailId} className="bg-surface-2/60">
          <td colSpan={5} className="border-b border-border px-4 pb-4 pt-1">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Payload</p>
            <pre className="max-h-72 overflow-auto rounded-md border border-border bg-surface p-3 font-mono text-xs leading-5">{JSON.stringify(delivery.payload, null, 2)}</pre>
            <p className="mt-2 break-all text-xs text-muted">
              HMAC-SHA256 of the JSON body with the endpoint secret: <code className="font-mono">{delivery.signature}</code>
            </p>
          </td>
        </tr>
      )}
    </>
  );
}
