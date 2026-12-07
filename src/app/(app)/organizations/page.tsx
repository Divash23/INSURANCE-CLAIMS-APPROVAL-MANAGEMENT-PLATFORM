"use client";

import { useState } from "react";
import { Building2, Pencil, Plus } from "lucide-react";
import { ListCard, Switch } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import { CreateOrganizationModal, EditOrganizationModal, type OrganizationRow } from "@/components/admin/organization-modals";
import { Alert, Badge, Button, EmptyState, PageHeader, Table, Td, Th } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { date } from "@/lib/format";

export default function OrganizationsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const allowed = user?.role === "super_admin";
  const list = useResource(allowed ? "orgs" : null, () => api.get<OrganizationRow[]>("/organizations"));
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<OrganizationRow | null>(null);

  if (!allowed) return <Alert tone="warning" title="Platform admins only">Organizations are managed by the platform super admin.</Alert>;

  const toggle = async (org: OrganizationRow, isActive: boolean) => {
    list.setData((d) => d && d.map((o) => (o._id === org._id ? { ...o, isActive } : o)));
    try {
      await api.patch(`/organizations/${org._id}`, { isActive });
      toast(`${org.name} ${isActive ? "reactivated" : "deactivated"}`);
    } catch (err) {
      toast(errorText(err), "error");
      void list.reload();
    }
  };

  return (
    <div>
      <PageHeader
        title="Organizations"
        description="Insurance companies (tenants) on the platform. Each organization's data is fully isolated."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New organization
          </Button>
        }
      />
      <ListCard loading={list.loading} error={list.error} onRetry={list.reload}>
        {!list.data?.length ? (
          <EmptyState title="No organizations yet" description="Create an organization together with its first admin." action={<Button onClick={() => setCreating(true)}>New organization</Button>} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Organization</Th>
                <Th className="text-right">Users</Th>
                <Th className="text-right">Claims</Th>
                <Th>Currency</Th>
                <Th>Default SLA</Th>
                <Th>Created</Th>
                <Th>Active</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((o) => (
                <tr key={o._id} className="hover:bg-surface-2/60">
                  <Td>
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                      <div>
                        <p className="font-medium">{o.name}</p>
                        <p className="font-mono text-xs text-muted">{o.slug}</p>
                      </div>
                      {!o.isActive && <Badge>Inactive</Badge>}
                    </div>
                  </Td>
                  <Td className="tabular text-right">{o.userCount}</Td>
                  <Td className="tabular text-right">{o.claimCount}</Td>
                  <Td>{o.currency}</Td>
                  <Td className="tabular whitespace-nowrap">{o.defaultSlaHours}h</Td>
                  <Td className="whitespace-nowrap text-muted">{date(o.createdAt)}</Td>
                  <Td>
                    <Switch checked={o.isActive} onChange={(v) => toggle(o, v)} label={`${o.name} active`} />
                  </Td>
                  <Td>
                    <button type="button" className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-text" onClick={() => setEditing(o)} aria-label={`Edit ${o.name}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </ListCard>
      <CreateOrganizationModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          setCreating(false);
          toast("Organization created with its admin account");
          void list.reload();
        }}
      />
      <EditOrganizationModal
        org={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          toast("Organization updated");
          void list.reload();
        }}
      />
    </div>
  );
}
