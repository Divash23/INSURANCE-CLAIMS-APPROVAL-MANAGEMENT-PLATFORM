"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  Building2,
  ClipboardList,
  FileStack,
  FileText,
  GitBranch,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PieChart,
  Scale,
  ScrollText,
  ShieldCheck,
  Users,
  Webhook,
  X,
} from "lucide-react";
import type { Role } from "@shared/types";
import { useAuth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/format";
import { cn, LoadingBlock } from "./ui";
import { NotificationBell } from "./notification-bell";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["super_admin", "org_admin", "claims_officer", "reviewer"] },
  { href: "/claims?mine=true", label: "My queue", icon: Inbox, roles: ["claims_officer", "reviewer", "org_admin"] },
  { href: "/claims", label: "Claims", icon: ClipboardList, roles: ["org_admin", "claims_officer", "reviewer", "customer"] },
  { href: "/policies", label: "My policies", icon: ShieldCheck, roles: ["customer"] },
  { href: "/products", label: "Products", icon: Package, roles: ["org_admin"] },
  { href: "/forms", label: "Form builder", icon: FileText, roles: ["org_admin"] },
  { href: "/workflows", label: "Workflows", icon: GitBranch, roles: ["org_admin"] },
  { href: "/rules", label: "Rules", icon: Scale, roles: ["org_admin"] },
  { href: "/reports", label: "Reports", icon: PieChart, roles: ["super_admin", "org_admin"] },
  { href: "/organizations", label: "Organizations", icon: Building2, roles: ["super_admin"] },
  { href: "/users", label: "Users", icon: Users, roles: ["super_admin", "org_admin"] },
  { href: "/audit", label: "Audit log", icon: ScrollText, roles: ["super_admin", "org_admin"] },
  { href: "/webhooks", label: "Webhooks", icon: Webhook, roles: ["org_admin"] },
  { href: "/notifications", label: "Notifications", icon: Bell, roles: ["super_admin", "org_admin", "claims_officer", "reviewer", "customer"] },
];

export function homeFor(role: Role): string {
  return role === "customer" ? "/claims" : "/dashboard";
}

function NavLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  const [search, setSearch] = useState("");
  useEffect(() => setSearch(window.location.search), [pathname]);
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.filter((item) => item.roles.includes(role)).map((item) => {
        const [path, qs] = item.href.split("?");
        const active = pathname === path || (pathname.startsWith(`${path}/`) && !qs) ? (qs ? search.includes(qs) : !search.includes("mine=true")) : false;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition",
              active ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-text",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <LoadingBlock label="Checking your session…" />;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-fg">
          <FileStack className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">ClaimFlow</p>
          <p className="truncate text-xs text-muted">{user.organization?.name ?? "Platform administration"}</p>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2">
        <NavLinks role={user.role} onNavigate={() => setMobileOpen(false)} />
      </div>
      <div className="border-t border-border p-3">
        <p className="truncate text-sm font-medium">{user.name}</p>
        <p className="truncate text-xs text-muted">{ROLE_LABELS[user.role]}</p>
        <button onClick={logout} className="mt-2 flex items-center gap-1.5 text-xs text-muted hover:text-danger">
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border bg-surface lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-border bg-surface">{sidebar}</aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-surface/90 px-4 backdrop-blur lg:px-8">
        <button className="rounded p-1.5 text-muted hover:bg-surface-2 lg:hidden" onClick={() => setMobileOpen((v) => !v)} aria-label="Toggle navigation">
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <div className="hidden text-xs text-muted lg:block">Demo environment · fake data only</div>
        <NotificationBell />
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 lg:px-8">{children}</main>
    </div>
  );
}
