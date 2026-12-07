"use client";

import { useState } from "react";
import { Plus, Trash2, Webhook } from "lucide-react";
import { ConfirmModal, ListCard } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import { CopyButton, CreateWebhookModal, DeliveryTableRow, type DeliveryRow, type WebhookRow } from "@/components/admin/webhook-parts";
import { Alert, Badge, Button, Card, CardHeader, EmptyState, PageHeader, Table, Th } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";
import { date } from "@/lib/format";

export default function WebhooksPage() {
  const toast = useToast();
  const data = useResource("webhooks", () => api.get<{ hooks: WebhookRow[]; deliveries: DeliveryRow[] }>("/webhooks"));
  const [creating, setCreating] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<WebhookRow | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const hooks = data.data?.hooks ?? [];
  const deliveries = data.data?.deliveries ?? [];
  const hookUrl = (id: string) => hooks.find((h) => h._id === id)?.url;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Webhooks"
        description="Notify external systems when claims change state."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Add endpoint
          </Button>
        }
      />

      <Alert tone="info" title="Deliveries are simulated">
        For this demo no outbound HTTP call is made. Each event is signed with your endpoint&apos;s secret (HMAC-SHA256 over the JSON body) and the exact payload and signature are recorded below, as a real sender would send them.
      </Alert>

      {secret && (
        <Alert tone="success" title="Endpoint created — copy the signing secret now">
          <p className="mb-2">This secret is shown only once. Use it to verify the signature of each delivery.</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-surface px-2 py-1 font-mono text-xs">{secret}</code>
            <CopyButton value={secret} />
            <Button size="sm" variant="ghost" onClick={() => setSecret(null)}>
              I&apos;ve saved it
            </Button>
          </div>
        </Alert>
      )}

      <ListCard loading={data.loading} error={data.error} onRetry={data.reload}>
        <CardHeader title="Endpoints" />
        {hooks.length === 0 ? (
          <EmptyState title="No endpoints yet" description="Add an endpoint to receive claim events." action={<Button onClick={() => setCreating(true)}>Add endpoint</Button>} />
        ) : (
          <ul className="divide-y divide-border">
            {hooks.map((h) => (
              <li key={h._id} className="flex items-start gap-3 px-4 py-3">
                <Webhook className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="break-all font-mono text-sm">{h.url}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {h.events.map((ev) => (
                      <Badge key={ev} tone="primary">
                        {ev}
                      </Badge>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {h.isActive ? "Active" : "Paused"} · added {date(h.createdAt)}
                  </p>
                </div>
                <button type="button" onClick={() => setDeleting(h)} className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" aria-label={`Delete ${h.url}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </ListCard>

      {!data.loading && !data.error && (
        <Card className="min-w-0">
          <CardHeader title="Recent deliveries" description="Last 25 events across all endpoints." />
          {deliveries.length === 0 ? (
            <EmptyState title="No deliveries yet" description="Deliveries appear here when claims are submitted, approved, rejected, need info or escalate." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th className="w-8">
                    <span className="sr-only">Expand</span>
                  </Th>
                  <Th>When</Th>
                  <Th>Event</Th>
                  <Th>Status</Th>
                  <Th>Signature</Th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <DeliveryTableRow key={d._id} delivery={d} hookUrl={hookUrl(d.webhookId)} expanded={expanded === d._id} onToggle={() => setExpanded((cur) => (cur === d._id ? null : d._id))} />
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}

      <CreateWebhookModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(s) => {
          setCreating(false);
          setSecret(s);
          toast("Webhook endpoint added");
          void data.reload();
        }}
      />
      <ConfirmModal
        open={Boolean(deleting)}
        title="Delete endpoint"
        message={
          <>
            Stop sending events to <code className="break-all font-mono">{deleting?.url}</code>?
          </>
        }
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await api.delete(`/webhooks/${deleting._id}`);
            toast("Endpoint deleted");
            setDeleting(null);
            void data.reload();
          } catch (err) {
            toast(errorText(err), "error");
          }
        }}
      />
    </div>
  );
}
