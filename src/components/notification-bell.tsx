"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { api } from "@/lib/api";
import { relative } from "@/lib/format";
import { cn } from "./ui";

interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  claimId: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Polls every 30s — simple and robust; a socket would be the next step at scale. */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?limit=8", { credentials: "same-origin" });
      if (!res.ok) return;
      const json = await res.json();
      setItems(json.data);
      setUnread(json.unread);
    } catch {
      /* offline — try again on next tick */
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const markAll = async () => {
    await api.post("/notifications/read-all");
    void load();
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((v) => !v)} className="relative rounded-lg p-2 text-muted transition-colors hover:bg-surface-2 hover:text-text" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open}>
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="tabular absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-on-solid ring-2 ring-surface">{unread > 99 ? "99+" : unread}</span>
        )}
      </button>
      {open && (
        <div className="animate-pop-in absolute right-0 mt-2 w-[min(23rem,calc(100vw-2rem))] origin-top-right overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && (
              <button onClick={markAll} className="text-xs text-primary hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up</p>}
            {items.map((n) => (
              <Link
                key={n._id}
                href={n.claimId ? `/claims/${n.claimId}` : "/notifications"}
                onClick={() => {
                  setOpen(false);
                  if (!n.readAt) void api.patch(`/notifications/${n._id}/read`).then(load);
                }}
                className={cn("relative block border-b border-border py-3 pl-8 pr-4 transition-colors last:border-0 hover:bg-surface-2", !n.readAt && "bg-primary-soft/30")}
              >
                {!n.readAt && <span aria-label="Unread" className="absolute left-3.5 top-[18px] h-2 w-2 rounded-full bg-primary" />}
                <p className="text-sm font-medium">{n.title}</p>
                <p className="line-clamp-2 text-xs text-muted">{n.message}</p>
                <p className="mt-1 text-[11px] text-muted">{relative(n.createdAt)}</p>
              </Link>
            ))}
          </div>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-border bg-surface-2/50 px-4 py-2.5 text-center text-xs font-medium text-primary hover:bg-surface-2">
            View all
          </Link>
        </div>
      )}
    </div>
  );
}
