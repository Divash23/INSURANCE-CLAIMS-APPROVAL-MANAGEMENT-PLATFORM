"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { INSURANCE_TYPES } from "@shared/types";
import { ListCard, SearchInput, Switch, useDebounced } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import { ProductEditorModal } from "@/components/products/product-editor-modal";
import type { ProductOptions, ProductRow } from "@/components/products/types";
import { Badge, Button, EmptyState, PageHeader, Pagination, Select, Table, Td, Th } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { money, titleCase } from "@/lib/format";

function LinkedCell({ item, empty }: { item: ProductRow["formId"]; empty: string }) {
  if (!item) return <span className="text-xs text-warning">{empty}</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="max-w-40 truncate">{item.name}</span>
      {item.latestVersion ? <Badge tone="success">v{item.latestVersion}</Badge> : <Badge tone="warning">Unpublished</Badge>}
    </span>
  );
}

export default function ProductsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? "INR";
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const list = useResource(`${q}|${type}|${page}`, () => api.page<ProductRow>("/products", { search: q, type, page, limit: 20 }));
  const options = useResource("options", () => api.get<ProductOptions>("/products/options"));
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [open, setOpen] = useState(false);

  const openEditor = (p: ProductRow | null) => {
    setEditing(p);
    setOpen(true);
  };

  const toggle = async (p: ProductRow, isActive: boolean) => {
    list.setData((d) => d && { ...d, data: d.data.map((r) => (r._id === p._id ? { ...r, isActive } : r)) });
    try {
      await api.patch(`/products/${p._id}`, { isActive });
      toast(`${p.name} ${isActive ? "activated" : "deactivated"}`);
    } catch (err) {
      toast(errorText(err), "error");
      void list.reload();
    }
  };

  return (
    <div>
      <PageHeader
        title="Insurance products"
        description="Each product links a claim form, an approval workflow, required documents and eligibility rules."
        actions={
          <Button onClick={() => openEditor(null)}>
            <Plus className="h-4 w-4" /> New product
          </Button>
        }
      />
      <ListCard
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        toolbar={
          <>
            <SearchInput
              label="Search products"
              placeholder="Search name or code…"
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
            />
            <Select
              aria-label="Filter by type"
              className="w-auto"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {INSURANCE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {titleCase(t)}
                </option>
              ))}
            </Select>
          </>
        }
        footer={<Pagination pagination={list.data?.pagination} onPage={setPage} />}
      >
        {!list.data?.data.length ? (
          <EmptyState
            title={q || type ? "No products match" : "No products yet"}
            description={q || type ? "Try a different search or filter." : "Create a product and link a form and workflow so customers can file claims."}
            action={!q && !type && <Button onClick={() => openEditor(null)}>New product</Button>}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Type</Th>
                <Th className="text-right">Coverage</Th>
                <Th className="text-right">Deductible</Th>
                <Th>Window</Th>
                <Th>Form</Th>
                <Th>Workflow</Th>
                <Th>Active</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {list.data.data.map((p) => (
                <tr key={p._id} className="hover:bg-surface-2/60">
                  <Td>
                    <button type="button" className="text-left font-medium text-primary hover:underline" onClick={() => openEditor(p)}>
                      {p.name}
                    </button>
                    <p className="font-mono text-xs text-muted">{p.code}</p>
                  </Td>
                  <Td>{titleCase(p.type)}</Td>
                  <Td className="tabular whitespace-nowrap text-right">{money(p.coverageLimit, currency)}</Td>
                  <Td className="tabular whitespace-nowrap text-right">{money(p.deductible, currency)}</Td>
                  <Td className="tabular whitespace-nowrap">{p.claimWindowDays} days</Td>
                  <Td>
                    <LinkedCell item={p.formId} empty="No form" />
                  </Td>
                  <Td>
                    <LinkedCell item={p.workflowId} empty="No workflow" />
                  </Td>
                  <Td>
                    <Switch checked={p.isActive} onChange={(v) => toggle(p, v)} label={`${p.name} active`} />
                  </Td>
                  <Td>
                    <button type="button" className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text" onClick={() => openEditor(p)} aria-label={`Edit ${p.name}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListCard>
      <ProductEditorModal
        open={open}
        product={editing}
        options={options.data}
        onClose={() => setOpen(false)}
        onSaved={() => {
          setOpen(false);
          toast(editing ? "Product updated" : "Product created");
          void list.reload();
        }}
      />
    </div>
  );
}
