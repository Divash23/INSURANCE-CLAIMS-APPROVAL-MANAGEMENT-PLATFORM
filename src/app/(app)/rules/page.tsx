"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { describeGroup } from "@shared/conditions";
import { ConfirmModal, ListCard, Switch } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import { RuleEditorModal } from "@/components/rules/rule-editor-modal";
import { RuleTester } from "@/components/rules/rule-tester";
import { describeAction, type ProductLite, type RuleRow } from "@/components/rules/types";
import { Badge, Button, EmptyState, PageHeader } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";

export default function RulesPage() {
  const toast = useToast();
  const rules = useResource("rules", () => api.page<RuleRow>("/rules", { limit: 100, sortBy: "order", sortOrder: "asc" }));
  const products = useResource("products", () => api.page<ProductLite>("/products", { limit: 100 }));
  const [editing, setEditing] = useState<RuleRow | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [deleting, setDeleting] = useState<RuleRow | null>(null);

  const rows = rules.data?.data ?? [];
  const productList = products.data?.data ?? [];
  const nextOrder = rows.length ? Math.min(10000, Math.max(...rows.map((r) => r.order)) + 10) : 100;

  const openEditor = (rule: RuleRow | null) => {
    setEditing(rule);
    setEditorOpen(true);
  };

  const toggle = async (rule: RuleRow, isActive: boolean) => {
    rules.setData((d) => d && { ...d, data: d.data.map((r) => (r._id === rule._id ? { ...r, isActive } : r)) });
    try {
      await api.patch(`/rules/${rule._id}`, { isActive });
      toast(`"${rule.name}" ${isActive ? "activated" : "deactivated"}`);
    } catch (err) {
      toast(errorText(err), "error");
      void rules.reload();
    }
  };

  return (
    <div>
      <PageHeader
        title="Business rules"
        description="Evaluated in order when a claim is submitted. Rules set flags, priority and document requests that workflows can route on."
        actions={
          <Button onClick={() => openEditor(null)}>
            <Plus className="h-4 w-4" /> New rule
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <ListCard loading={rules.loading} error={rules.error} onRetry={rules.reload}>
          {rows.length === 0 ? (
            <EmptyState title="No rules yet" description="Add a rule, e.g. require senior approval when the amount is above 5,00,000." action={<Button onClick={() => openEditor(null)}>New rule</Button>} />
          ) : (
            <ol className="divide-y divide-border">
              {rows.map((rule) => (
                <li key={rule._id} className="flex gap-3 px-4 py-4">
                  <span className="tabular mt-0.5 shrink-0 self-start rounded-md bg-surface-2 px-1.5 py-0.5 text-xs font-medium text-muted ring-1 ring-inset ring-border" title="Evaluation order">
                    #{rule.order}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className={rule.isActive ? "text-sm font-semibold" : "text-sm font-semibold text-muted"}>{rule.name}</h2>
                      {!rule.isActive && <Badge>Inactive</Badge>}
                      {rule.stopProcessing && <Badge tone="warning">Stops processing</Badge>}
                    </div>
                    {rule.description && <p className="text-sm text-muted">{rule.description}</p>}
                    <div className="flex flex-wrap gap-1">
                      {rule.productIds.length ? (
                        rule.productIds.map((p) => (
                          <Badge key={p._id} tone="info">
                            {p.name}
                          </Badge>
                        ))
                      ) : (
                        <Badge>All products</Badge>
                      )}
                    </div>
                    <p className="text-xs">
                      <span className="font-medium text-muted">When </span>
                      <span className="break-words font-mono">{describeGroup(rule.condition)}</span>
                    </p>
                    <p className="text-xs">
                      <span className="font-medium text-muted">Then </span>
                      {rule.actions.map(describeAction).join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-start">
                    <Switch checked={rule.isActive} onChange={(v) => toggle(rule, v)} label={`${rule.name} active`} />
                    <div className="flex">
                      <button type="button" className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text" onClick={() => openEditor(rule)} aria-label={`Edit ${rule.name}`}>
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" className="rounded p-1.5 text-muted hover:bg-danger-soft hover:text-danger" onClick={() => setDeleting(rule)} aria-label={`Delete ${rule.name}`}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </ListCard>
        <div className="min-w-0">
          <RuleTester products={productList} />
        </div>
      </div>

      <RuleEditorModal
        open={editorOpen}
        rule={editing}
        products={productList}
        nextOrder={nextOrder}
        onClose={() => setEditorOpen(false)}
        onSaved={() => {
          setEditorOpen(false);
          toast(editing ? "Rule updated" : "Rule created");
          void rules.reload();
        }}
      />
      <ConfirmModal
        open={Boolean(deleting)}
        title="Delete rule"
        message={
          <>
            Delete <strong>{deleting?.name}</strong>? Claims already submitted keep their results; new claims will no longer be evaluated against it.
          </>
        }
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await api.delete(`/rules/${deleting._id}`);
            toast("Rule deleted");
            setDeleting(null);
            void rules.reload();
          } catch (err) {
            toast(errorText(err), "error");
          }
        }}
      />
    </div>
  );
}
