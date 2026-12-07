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
  Search,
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

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV: NavSection[] = [
  {
    title: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["super_admin", "org_admin", "claims_officer", "reviewer"] },
      { href: "/claims?mine=true", label: "My queue", icon: Inbox, roles: ["claims_officer", "reviewer", "org_admin"] },
      { href: "/claims", label: "Claims", icon: ClipboardList, roles: ["org_admin", "claims_officer", "reviewer", "customer"] },
      { href: "/policies", label: "My policies", icon: ShieldCheck, roles: ["customer"] },
      { href: "/notifications", label: "Notifications", icon: Bell, roles: ["super_admin", "org_admin", "claims_officer", "reviewer", "customer"] },
    ],
  },
  {
    title: "Configuration",
    items: [
      { href: "/products", label: "Products", icon: Package, roles: ["org_admin"] },
      { href: "/forms", label: "Form builder", icon: FileText, roles: ["org_admin"] },
      { href: "/workflows", label: "Workflows", icon: GitBranch, roles: ["org_admin"] },
      { href: "/rules", label: "Rules", icon: Scale, roles: ["org_admin"] },
      { href: "/webhooks", label: "Webhooks", icon: Webhook, roles: ["org_admin"] },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/reports", label: "Reports", icon: PieChart, roles: ["super_admin", "org_admin"] },
      { href: "/organizations", label: "Organizations", icon: Building2, roles: ["super_admin"] },
      { href: "/users", label: "Users", icon: Users, roles: ["super_admin", "org_admin"] },
      { href: "/audit", label: "Audit log", icon: ScrollText, roles: ["super_admin", "org_admin"] },
    ],
  },
];

export function homeFor(role: Role): string {
  return role === "customer" ? "/claims" : "/dashboard";
}

export function initials(name: string): string {
  const parts = name
    .replace(/^(mr|mrs|ms|dr)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function NavLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const pathname = usePathname();
  const [search, setSearch] = useState("");
  useEffect(() => setSearch(window.location.search), [pathname]);
  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((item) => item.roles.includes(role)) })).filter((s) => s.items.length);
  const showTitles = sections.length > 1;

  return (
    <nav className="flex flex-col gap-5" aria-label="Main">
      {sections.map((section) => (
        <div key={section.title}>
          {showTitles && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-nav-muted/80">{section.title}</p>}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const [path, qs] = item.href.split("?");
              const active = pathname === path || (pathname.startsWith(`${path}/`) && !qs) ? (qs ? search.includes(qs) : !search.includes("mine=true")) : false;
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-nav-accent",
                      active ? "bg-nav-active text-white" : "text-nav-muted hover:bg-nav-hover hover:text-nav-fg",
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", active ? "text-nav-accent" : "text-nav-muted group-hover:text-nav-fg")} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Header search: jumps to the claims list with the query applied (claim number, policy, claimant). */
function ClaimSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState("");
  // The claims list has its own search box; a second one in the header would compete with it.
  if (pathname === "/claims") return <div className="hidden md:block" />;
  return (
    <form
      role="search"
      className="relative hidden w-full max-w-sm md:block"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        router.push(term ? `/claims?search=${encodeURIComponent(term)}` : "/claims");
      }}
    >
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        type="search"
        placeholder="Search claims by number, policy or name"
        aria-label="Search claims"
        className="h-9 w-full rounded-lg border border-border bg-surface-2/70 pl-9 pr-3 text-sm text-text placeholder:text-muted/80 transition-[border-color,box-shadow,background-color] hover:border-border-strong focus:border-primary focus:bg-surface focus:outline-none focus:ring-[3px] focus:ring-[var(--ring)]"
      />
    </form>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => setMobileOpen(false), [pathname]);

  if (loading || !user) return <LoadingBlock label="Checking your session…" />;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 pb-4 pt-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white shadow-sm ring-1 ring-white/15">
          <FileStack className="h-4 w-4" />
        </div>
        <p className="text-[15px] font-semibold tracking-tight text-white">ClaimFlow</p>
      </div>

      <div className="mx-3 mb-5 flex items-center gap-2.5 rounded-lg border border-nav-border bg-nav-hover px-3 py-2.5">
        <Building2 aria-hidden className="h-4 w-4 shrink-0 text-nav-muted" />
        <div className="min-w-0">
          <p className="text-[11px] leading-tight text-nav-muted">{user.organization ? "Organization" : "Scope"}</p>
          <p className="truncate text-[13px] font-medium leading-snug text-nav-fg" title={user.organization?.name}>
            {user.organization?.name ?? "Platform administration"}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <NavLinks role={user.role} onNavigate={() => setMobileOpen(false)} />
      </div>

      <div className="flex items-center gap-2.5 border-t border-nav-border px-4 py-3.5">
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-nav-active text-xs font-semibold text-nav-accent">
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-nav-fg">{user.name}</p>
          <p className="truncate text-xs text-nav-muted">{ROLE_LABELS[user.role]}</p>
        </div>
        <button onClick={logout} className="rounded-md p-1.5 text-nav-muted transition-colors hover:bg-nav-hover hover:text-white" aria-label="Sign out" title="Sign out">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-nav lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-[#0b1730]/50 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-nav shadow-lg">{sidebar}</aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface/85 px-4 backdrop-blur-md lg:px-8">
        <button className="-ml-1 rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-text lg:hidden" onClick={() => setMobileOpen((v) => !v)} aria-label="Toggle navigation" aria-expanded={mobileOpen}>
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <Link href={homeFor(user.role)} className="flex items-center gap-2 lg:hidden">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand text-white">
            <FileStack className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-semibold">ClaimFlow</span>
        </Link>
        {user.role !== "super_admin" && <ClaimSearch />}
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning ring-1 ring-inset ring-warning/25 sm:inline-flex" title="All organizations, people and claims are fictional">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
            Demo data
          </span>
          <NotificationBell />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  );
}
