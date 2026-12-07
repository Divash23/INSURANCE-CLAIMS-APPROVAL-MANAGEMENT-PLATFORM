"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ListCard, SearchInput } from "@/components/admin/common";
import { useDebounced } from "@/components/admin/use-debounced";
import { useResource } from "@/components/admin/use-resource";
import { Alert, Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Pagination, Select, Table, Td, Th } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { date, money, titleCase } from "@/lib/format";
import type { PolicyRow } from "@/app/(app)/policies/policy";

const STATUS_TONE = { active: "success", expired: "neutral", cancelled: "danger" } as const;

interface CustomerOption {
  _id: string;
  name: string;
  email: string;
}

interface ProductOption {
  _id: string;
  name: string;
  code: string;
  coverageLimit: number;
  isActive: boolean;
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Org admin view: every policy in the organization, and issuing new ones. */
export function AdminPolicies() {
  const { user, can } = useAuth();
  const toast = useToast();
  const currency = user?.organization?.currency ?? "INR";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const list = useResource(`${q}|${page}`, () => api.page<PolicyRow>("/policies", { search: q, page, limit: 20, sortBy: "startDate", sortOrder: "desc" }));
  const [issuing, setIssuing] = useState(false);
  const canIssue = can("policies:manage");

  return (
    <div>
      <PageHeader
        title="Policies"
        description="Customers can only file claims against an active policy."
        actions={
          canIssue && (
            <Button onClick={() => setIssuing(true)}>
              <Plus className="h-4 w-4" /> Issue policy
            </Button>
          )
        }
      />
      <ListCard
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        toolbar={
          <SearchInput
            label="Search policies"
            placeholder="Search policy number…"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
          />
        }
        footer={<Pagination pagination={list.data?.pagination} onPage={setPage} />}
      >
        {!list.data?.data.length ? (
          <EmptyState
            title={q ? "No matching policies" : "No policies yet"}
            description={q ? "Try another policy number." : "Issue a policy to a customer so they can file claims."}
            action={
              !q && canIssue ? (
                <Button onClick={() => setIssuing(true)}>
                  <Plus className="h-4 w-4" /> Issue policy
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Policy</Th>
                <Th>Customer</Th>
                <Th className="text-right">Sum insured</Th>
                <Th>Cover period</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {list.data.data.map((p) => (
                <tr key={p._id}>
                  <Td>
                    <p className="font-mono text-xs font-medium">{p.policyNumber}</p>
                    <p className="text-xs text-muted">{p.productId?.name ?? "Unknown product"}</p>
                  </Td>
                  <Td>
                    <p className="font-medium">{p.customerId?.name ?? "—"}</p>
                    <p className="text-xs text-muted">{p.customerId?.email}</p>
                  </Td>
                  <Td className="tabular whitespace-nowrap text-right">{money(p.sumInsured, currency)}</Td>
                  <Td className="whitespace-nowrap">
                    {date(p.startDate)} – {date(p.endDate)}
                  </Td>
                  <Td>
                    <Badge tone={STATUS_TONE[p.status] ?? "neutral"}>{titleCase(p.status)}</Badge>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListCard>

      <IssuePolicyModal
        open={issuing}
        currency={currency}
        onClose={() => setIssuing(false)}
        onIssued={(policyNumber) => {
          setIssuing(false);
          toast(`Policy ${policyNumber} issued`);
          setPage(1);
          void list.reload();
        }}
      />
    </div>
  );
}

function IssuePolicyModal({ open, currency, onClose, onIssued }: { open: boolean; currency: string; onClose: () => void; onIssued: (policyNumber: string) => void }) {
  const id = useId();
  const customers = useResource(open ? "customers" : null, () => api.page<CustomerOption>("/users", { role: "customer", limit: 100, sortBy: "name", sortOrder: "asc" }));
  const products = useResource(open ? "products" : null, () => api.page<ProductOption>("/products", { limit: 100 }));
  const activeProducts = useMemo(() => (products.data?.data ?? []).filter((p) => p.isActive), [products.data]);

  const blank = () => {
    const start = new Date();
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    end.setDate(end.getDate() - 1);
    return { customerId: "", productId: "", sumInsured: "", startDate: isoDate(start), endDate: isoDate(end) };
  };
  const [form, setForm] = useState(blank);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(blank());
      setSubmitted(false);
      setError(null);
    }
  }, [open]);

  const set = <K extends keyof typeof form>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const product = activeProducts.find((p) => p._id === form.productId);
  const amount = Number(form.sumInsured);
  const errors = {
    customerId: !form.customerId ? "Choose a customer" : undefined,
    productId: !form.productId ? "Choose a product" : undefined,
    sumInsured: !(amount > 0) ? "Enter an amount" : product && amount > product.coverageLimit ? `Cannot be more than ${money(product.coverageLimit, currency)}` : undefined,
    startDate: !form.startDate ? "Choose a start date" : undefined,
    endDate: !form.endDate ? "Choose an end date" : form.startDate && form.endDate <= form.startDate ? "Must be after the start date" : undefined,
  };
  const show = (k: keyof typeof errors) => (submitted ? errors[k] : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    setSaving(true);
    setError(null);
    try {
      const policy = await api.post<{ policyNumber: string }>("/policies", { ...form, sumInsured: amount });
      onIssued(policy.policyNumber);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const loading = customers.loading || products.loading;
  const noCustomers = !loading && customers.data?.data.length === 0;
  const noProducts = !loading && products.data !== null && activeProducts.length === 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Issue policy"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} loading={saving} disabled={noCustomers || noProducts}>
            Issue policy
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        {(customers.error || products.error) && <Alert tone="danger">{customers.error ?? products.error}</Alert>}
        {noCustomers && (
          <Alert tone="info">
            No customers yet. Customers can sign up from the sign-in page, or you can add one under{" "}
            <Link href="/users" className="font-medium underline">
              Users
            </Link>
            .
          </Alert>
        )}
        {noProducts && (
          <Alert tone="info">
            No active products yet.{" "}
            <Link href="/products" className="font-medium underline">
              Create a product
            </Link>{" "}
            first.
          </Alert>
        )}
        <Field label="Customer" required htmlFor={`${id}-customer`} error={show("customerId")}>
          <Select id={`${id}-customer`} value={form.customerId} disabled={loading} invalid={Boolean(show("customerId"))} onChange={(e) => set("customerId", e.target.value)}>
            <option value="">{loading ? "Loading…" : "Select customer…"}</option>
            {customers.data?.data.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name} ({c.email})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Product" required htmlFor={`${id}-product`} error={show("productId")}>
          <Select id={`${id}-product`} value={form.productId} disabled={loading} invalid={Boolean(show("productId"))} onChange={(e) => set("productId", e.target.value)}>
            <option value="">{loading ? "Loading…" : "Select product…"}</option>
            {activeProducts.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.code})
              </option>
            ))}
          </Select>
        </Field>
        <Field label={`Sum insured (${currency})`} required htmlFor={`${id}-sum`} error={show("sumInsured")} hint={product ? `Up to ${money(product.coverageLimit, currency)}` : undefined}>
          <Input id={`${id}-sum`} type="number" inputMode="numeric" min={1} value={form.sumInsured} invalid={Boolean(show("sumInsured"))} onChange={(e) => set("sumInsured", e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" required htmlFor={`${id}-start`} error={show("startDate")}>
            <Input id={`${id}-start`} type="date" value={form.startDate} invalid={Boolean(show("startDate"))} onChange={(e) => set("startDate", e.target.value)} />
          </Field>
          <Field label="End date" required htmlFor={`${id}-end`} error={show("endDate")}>
            <Input id={`${id}-end`} type="date" value={form.endDate} min={form.startDate} invalid={Boolean(show("endDate"))} onChange={(e) => set("endDate", e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
