"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCheck } from "lucide-react";
import { ListCard } from "@/components/admin/common";
import { useResource } from "@/components/admin/use-resource";
import { Button, EmptyState, PageHeader, Pagination, Tabs, cn } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorText, type Paged } from "@/lib/api";
import { dateTime, relative } from "@/lib/format";

interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  claimId: string | null;
  readAt: string | null;
  createdAt: string;
}

type Filter = "all" | "unread";

export default function NotificationsPage() {
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [markingAll, setMarkingAll] = useState(false);
  const list = useResource(`${filter}|${page}`, async () => (await api.page<NotificationItem>("/notifications", { unread: filter === "unread" ? "true" : undefined, page, limit: 20 })) as Paged<NotificationItem> & { unread: number });
  const unread = list.data?.unread ?? 0;

  const markRead = async (n: NotificationItem) => {
    if (n.readAt) return;
    const readAt = new Date().toISOString();
    list.setData((d) => d && { ...d, unread: Math.max(0, d.unread - 1), data: d.data.map((x) => (x._id === n._id ? { ...x, readAt } : x)) });
    try {
      await api.patch(`/notifications/${n._id}/read`);
    } catch (err) {
      toast(errorText(err), "error");
      void list.reload();
    }
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await api.post("/notifications/read-all");
      toast("All notifications marked as read");
      void list.reload();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description={unread ? `${unread} unread` : "You're all caught up."}
        actions={
          <Button variant="secondary" onClick={markAll} loading={markingAll} disabled={unread === 0}>
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        }
      />
      <div className="mb-3">
        <Tabs<Filter>
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          tabs={[
            { value: "all", label: "All" },
            { value: "unread", label: `Unread${unread ? ` (${unread})` : ""}` },
          ]}
        />
      </div>
      <ListCard loading={list.loading} error={list.error} onRetry={list.reload} footer={<Pagination pagination={list.data?.pagination} onPage={setPage} />}>
        {!list.data?.data.length ? (
          <EmptyState title={filter === "unread" ? "No unread notifications" : "No notifications yet"} description="You'll be notified about claim assignments, decisions and escalations." />
        ) : (
          <ul className="divide-y divide-border">
            {list.data.data.map((n) => (
              <li key={n._id} className={cn("flex items-start gap-3 px-4 py-3", !n.readAt && "bg-primary-soft/40")}>
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-primary")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", !n.readAt && "font-semibold")}>
                    {n.title}
                    {!n.readAt && <span className="sr-only"> (unread)</span>}
                  </p>
                  <p className="text-sm text-muted">{n.message}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                    <time dateTime={n.createdAt} title={dateTime(n.createdAt)} className="text-muted">
                      {relative(n.createdAt)}
                    </time>
                    {n.claimId && (
                      <Link href={`/claims/${n.claimId}`} onClick={() => void markRead(n)} className="font-medium text-primary hover:underline">
                        Open claim →
                      </Link>
                    )}
                  </div>
                </div>
                {!n.readAt && (
                  <Button size="sm" variant="ghost" onClick={() => markRead(n)}>
                    Mark read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </ListCard>
    </div>
  );
}
