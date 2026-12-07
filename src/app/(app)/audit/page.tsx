"use client";

import { useState } from "react";
import { AuditRow, type AuditEntry } from "@/components/admin/audit-row";
import { ListCard, SearchInput, useDebounced } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import type { OrgOption } from "@/components/admin/user-modals";
import { Button, EmptyState, Input, PageHeader, Pagination, Select, Table, Th } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { titleCase } from "@/lib/format";

const ENTITY_TYPES = ["claim", "document", "form", "workflow", "product", "rule", "user", "organization", "webhook"];
const COMMON_ACTIONS = [
  "claim.submitted",
  "claim.withdrawn",
  "claim.info_requested",
  "claim.info_provided",
  "approve",
  "reject",
  "request_info",
  "workflow.stage_entered",
  "workflow.escalated",
  "workflow.published",
  "form.published",
  "document.uploaded",
  "document.verification_changed",
  "product.updated",
  "rule.updated",
  "user.created",
  "user.updated",
];

export default function AuditPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const [search, setSearch] = useState("");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [org, setOrg] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const q = useDebounced(search);
  const actionQ = useDebounced(action.trim());
  const list = useResource(`${q}|${entityType}|${actionQ}|${org}|${page}`, () => api.page<AuditEntry>("/audit-logs", { search: q, entityType, action: actionQ, organizationId: org, page, limit: 25 }));
  const orgs = useResource(isSuperAdmin ? "orgs" : null, () => api.get<OrgOption[]>("/organizations"));
  const filtered = Boolean(q || entityType || actionQ || org);

  const toggle = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const reset = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <div>
      <PageHeader title="Audit log" description="Immutable record of every configuration change and claim decision — who did what, when, and what changed." />
      <ListCard
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        toolbar={
          <>
            <SearchInput label="Search audit log" placeholder="Search summaries…" value={search} onChange={reset(setSearch)} />
            <Select aria-label="Filter by entity type" className="w-auto" value={entityType} onChange={(e) => reset(setEntityType)(e.target.value)}>
              <option value="">All entities</option>
              {ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {titleCase(t)}
                </option>
              ))}
            </Select>
            <datalist id="audit-actions">
              {COMMON_ACTIONS.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
            <Input aria-label="Filter by action" list="audit-actions" placeholder="Action, e.g. approve" className="w-full font-mono sm:w-56" value={action} onChange={(e) => reset(setAction)(e.target.value)} />
            {isSuperAdmin && (
              <Select aria-label="Filter by organization" className="w-auto max-w-[14rem]" value={org} onChange={(e) => reset(setOrg)(e.target.value)}>
                <option value="">All organizations</option>
                {orgs.data?.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            )}
            {filtered && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setEntityType("");
                  setAction("");
                  setOrg("");
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            )}
          </>
        }
        footer={<Pagination pagination={list.data?.pagination} onPage={setPage} />}
      >
        {!list.data?.data.length ? (
          <EmptyState title={filtered ? "No entries match these filters" : "No audit entries yet"} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-8">
                  <span className="sr-only">Expand</span>
                </Th>
                <Th>When</Th>
                <Th>Actor</Th>
                <Th>Entity / action</Th>
                <Th>Summary</Th>
              </tr>
            </thead>
            <tbody>
              {list.data.data.map((entry) => (
                <AuditRow key={entry._id} entry={entry} colSpan={5} expanded={expanded.has(entry._id)} onToggle={() => toggle(entry._id)} />
              ))}
            </tbody>
          </Table>
        )}
      </ListCard>
    </div>
  );
}
