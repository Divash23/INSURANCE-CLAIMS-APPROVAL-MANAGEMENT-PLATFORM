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
      <button onClick={() => setOpen((v) => !v)} className="relative rounded-md p-2 text-muted hover:bg-surface-2 hover:text-text" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-border bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && (
              <button onClick={markAll} className="text-xs text-primary hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">You&apos;re all caught up</p>}
            {items.map((n) => (
              <Link
                key={n._id}
                href={n.claimId ? `/claims/${n.claimId}` : "/notifications"}
                onClick={() => {
                  setOpen(false);
                  if (!n.readAt) void api.patch(`/notifications/${n._id}/read`).then(load);
                }}
                className={cn("block border-b border-border px-3 py-2.5 last:border-0 hover:bg-surface-2", !n.readAt && "bg-primary-soft/40")}
              >
                <p className="text-sm font-medium">{n.title}</p>
                <p className="line-clamp-2 text-xs text-muted">{n.message}</p>
                <p className="mt-0.5 text-[11px] text-muted">{relative(n.createdAt)}</p>
              </Link>
            ))}
          </div>
          <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-border px-3 py-2 text-center text-xs text-primary hover:underline">
            View all
          </Link>
        </div>
      )}
    </div>
  );
}
