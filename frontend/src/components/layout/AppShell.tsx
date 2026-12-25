"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  BookOpen,
  Cpu,
  FolderKanban,
  Gauge,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Segmented } from "@/components/ui/Segmented";
import { useHealth } from "@/hooks/useHealth";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

const NAV_ITEMS: Array<{ label: string; href: string; icon: LucideIcon }> = [
  { label: "Dashboard", href: "/dashboard", icon: Gauge },
  { label: "Traces", href: "/traces", icon: Activity },
  { label: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "GPU monitor", href: "/gpu", icon: Cpu },
  { label: "Docs and setup", href: "/docs", icon: BookOpen },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { sidebarCollapsed, toggleSidebar, currency, setCurrency } = useUIStore();
  const { accessToken, user, selectedProjectId, setSelectedProjectId, clearSession } =
    useAuthStore();
  const { data: health } = useHealth();

  useEffect(() => {
    // Read the store directly: on a page refresh the first render still has the
    // server's empty session, and redirecting on that would sign people out.
    if (!useAuthStore.getState().accessToken) {
      router.replace("/login");
    }
  }, [accessToken, router]);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.listProjects(),
    enabled: Boolean(accessToken),
  });

  useEffect(() => {
    if (projects && projects.length > 0 && !selectedProjectId) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId, setSelectedProjectId]);

  const handleLogout = () => {
    clearSession();
    router.replace("/login");
  };

  if (!accessToken) {
    return (
      <div className="desk flex min-h-screen items-center justify-center text-sm text-fg-2">
        Loading
      </div>
    );
  }

  const nav = (collapsed: boolean) => (
    <nav aria-label="App" className="flex-1 space-y-0.5 overflow-y-auto p-3">
      {NAV_ITEMS.map(({ label, href, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            title={collapsed ? label : undefined}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            onClick={() => setDrawerOpen(false)}
            className={`flex h-9 items-center gap-2.5 rounded-lg border px-[11px] text-sm transition-colors ${
              active
                ? "border-line bg-card text-fg"
                : "border-transparent text-fg-2 hover:bg-raised hover:text-fg"
            }`}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.5} />
            {!collapsed && label}
          </Link>
        );
      })}
    </nav>
  );

  const account = (collapsed: boolean) => (
    <div className="border-t border-line p-3">
      {!collapsed && user && (
        <div className="px-3 pb-2 pt-1">
          <div className="truncate text-sm">{user.full_name}</div>
          <div className="truncate text-[13px] text-fg-3">{user.email}</div>
        </div>
      )}
      <button
        type="button"
        onClick={handleLogout}
        aria-label="Sign out"
        className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm text-fg-2 transition-colors hover:bg-raised hover:text-fg"
      >
        <LogOut className="size-4 shrink-0" strokeWidth={1.5} />
        {!collapsed && "Sign out"}
      </button>
    </div>
  );

  return (
    <div className="desk flex min-h-screen">
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-sunken lg:flex ${
          sidebarCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-line ${
            sidebarCollapsed ? "justify-center" : "justify-between pl-6 pr-3"
          }`}
        >
          {!sidebarCollapsed && <BrandLogo href="/dashboard" />}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-9 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-raised hover:text-fg"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="size-4" strokeWidth={1.5} />
            ) : (
              <PanelLeftClose className="size-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
        {nav(sidebarCollapsed)}
        {account(sidebarCollapsed)}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-fg/30"
          />
          <div className="relative flex w-72 max-w-[85vw] flex-col border-r border-line bg-sunken">
            <div className="flex h-16 shrink-0 items-center border-b border-line pl-6">
              <BrandLogo href="/dashboard" />
            </div>
            {nav(false)}
            {account(false)}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-page px-4 sm:px-8">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setDrawerOpen(true)}
            className="-ml-2 flex size-9 shrink-0 items-center justify-center rounded-lg text-fg-2 lg:hidden"
          >
            <Menu className="size-4" strokeWidth={1.5} />
          </button>
          <label htmlFor="active-project-select" className="hidden text-sm text-fg-3 sm:block">
            Project
          </label>
          <select
            id="active-project-select"
            aria-label="Project"
            value={selectedProjectId ?? ""}
            onChange={(e) => setSelectedProjectId(e.target.value || null)}
            className="field max-w-60"
          >
            {!projects?.length && <option value="">No projects yet</option>}
            {projects?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="ml-auto flex shrink-0 items-center gap-5">
            <span className="hidden md:block">
              <StatusBadge variant={health?.status === "ok" ? "ok" : "degraded"}>
                {health?.status === "ok" ? "API online" : "API offline"}
              </StatusBadge>
            </span>
            <Segmented
              label="Currency"
              value={currency}
              onChange={setCurrency}
              options={[
                ["USD", "USD"],
                ["INR", "INR"],
              ]}
            />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1536px] flex-1 px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}

/** Page title row shared by every app screen. */
export function PageHeader({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h1 className="text-[28px] font-medium leading-8">{title}</h1>
        {detail && <p className="mt-2 text-sm text-fg-2">{detail}</p>}
      </div>
      {children}
    </div>
  );
}
