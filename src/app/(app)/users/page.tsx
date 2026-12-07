"use client";

import { useState } from "react";
import { Pencil, UserPlus } from "lucide-react";
import { ROLES, type Role } from "@shared/types";
import { ListCard, SearchInput, useDebounced } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import { CreateUserModal, EditUserModal, type OrgOption, type UserRow } from "@/components/admin/user-modals";
import { Badge, Button, EmptyState, PageHeader, Pagination, Select, Table, Td, Th } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS, relative } from "@/lib/format";

const ROLE_TONES: Record<Role, "violet" | "primary" | "info" | "neutral" | "warning"> = {
  super_admin: "warning",
  org_admin: "violet",
  claims_officer: "primary",
  reviewer: "info",
  customer: "neutral",
};

export default function UsersPage() {
  const toast = useToast();
  const { user: me } = useAuth();
  const isSuperAdmin = me?.role === "super_admin";
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [org, setOrg] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const list = useResource(`${q}|${role}|${org}|${page}`, () => api.page<UserRow>("/users", { search: q, role, organizationId: org, page, limit: 20 }));
  const orgs = useResource(isSuperAdmin ? "orgs" : null, () => api.get<OrgOption[]>("/organizations"));
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Users"
        description={isSuperAdmin ? "Everyone on the platform, across all organizations." : "Staff and customers in your organization."}
        actions={
          <Button onClick={() => setCreating(true)}>
            <UserPlus className="h-4 w-4" /> New user
          </Button>
        }
      />
      <ListCard
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        toolbar={
          <>
            <SearchInput label="Search users" placeholder="Search name or email…" value={search} onChange={resetPage(setSearch)} />
            <Select aria-label="Filter by role" className="w-auto" value={role} onChange={(e) => resetPage(setRole)(e.target.value)}>
              <option value="">All roles</option>
              {ROLES.filter((r) => isSuperAdmin || r !== "super_admin").map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
            {isSuperAdmin && (
              <Select aria-label="Filter by organization" className="w-auto max-w-[14rem]" value={org} onChange={(e) => resetPage(setOrg)(e.target.value)}>
                <option value="">All organizations</option>
                {orgs.data?.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            )}
          </>
        }
        footer={<Pagination pagination={list.data?.pagination} onPage={setPage} />}
      >
        {!list.data?.data.length ? (
          <EmptyState title="No users found" description={q || role || org ? "Try clearing the filters." : undefined} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>User</Th>
                <Th>Role</Th>
                {isSuperAdmin && <Th>Organization</Th>}
                <Th>Status</Th>
                <Th>Last sign-in</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {list.data.data.map((u) => (
                <tr key={u._id} className="hover:bg-surface-2/60">
                  <Td>
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-muted">
                      {u.email}
                      {u.title ? ` · ${u.title}` : ""}
                    </p>
                  </Td>
                  <Td>
                    <Badge tone={ROLE_TONES[u.role]}>{ROLE_LABELS[u.role]}</Badge>
                  </Td>
                  {isSuperAdmin && <Td className="whitespace-nowrap">{u.organizationId?.name ?? <span className="text-muted">Platform</span>}</Td>}
                  <Td>{u.isActive ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}</Td>
                  <Td className="whitespace-nowrap text-muted">{u.lastLoginAt ? relative(u.lastLoginAt) : "Never"}</Td>
                  <Td>
                    {u.role !== "super_admin" && (
                      <button type="button" className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text" onClick={() => setEditing(u)} aria-label={`Edit ${u.name}`}>
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListCard>

      <CreateUserModal
        open={creating}
        onClose={() => setCreating(false)}
        orgs={orgs.data ?? []}
        isSuperAdmin={isSuperAdmin}
        onCreated={() => {
          setCreating(false);
          toast("User created");
          void list.reload();
        }}
      />
      <EditUserModal
        user={editing}
        isSelf={editing?._id === me?.id}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          toast("User updated");
          void list.reload();
        }}
      />
    </div>
  );
}
