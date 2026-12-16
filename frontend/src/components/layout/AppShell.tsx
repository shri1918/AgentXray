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
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { useHealth } from "@/hooks/useHealth";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";

interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: <Gauge className="h-4 w-4" /> },
  { label: "Live Traces", href: "/traces", icon: <Activity className="h-4 w-4" /> },
  { label: "Projects", href: "/projects", icon: <FolderKanban className="h-4 w-4" /> },
  { label: "Analytics", href: "/analytics", icon: <BarChart3 className="h-4 w-4" /> },
  { label: "GPU Monitor", href: "/gpu", icon: <Cpu className="h-4 w-4" /> },
  { label: "Docs & Setup", href: "/docs", icon: <BookOpen className="h-4 w-4" /> },
  { label: "Settings", href: "/settings", icon: <Settings className="h-4 w-4" /> },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { sidebarCollapsed, toggleSidebar, currency, setCurrency } = useUIStore();
  const { accessToken, user, selectedProjectId, setSelectedProjectId, clearSession } =
    useAuthStore();
  const { data: health } = useHealth();

  useEffect(() => {
    if (!accessToken) {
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
      <div className="flex min-h-screen items-center justify-center bg-[#e7d7ba] text-xs font-medium text-[#1b274a]">
        Redirecting to login...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#e7d7ba] text-[#1b274a]">
      <aside
        className={`flex flex-col border-r border-[#1b274a]/15 bg-[#f5ebd8] transition-all duration-150 ${
          sidebarCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-[#1b274a]/15 px-4">
          {!sidebarCollapsed && (
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1b274a] font-mono text-xs font-bold text-[#f38c2b] shadow-sm">
                AX
              </span>
              <span className="text-sm font-bold tracking-tight text-[#1b274a]">
                AgentXray
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-md p-1.5 text-[#1b274a]/70 hover:bg-[#e7d7ba] hover:text-[#1b274a]"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-2.5">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[#f38c2b] text-[#1b274a] shadow-sm"
                    : "text-[#1b274a]/75 hover:bg-[#e7d7ba]/80 hover:text-[#1b274a]"
                }`}
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#1b274a]/15 p-3">
          {!sidebarCollapsed && user && (
            <div className="mb-2 truncate text-xs text-[#1b274a]">
              <div className="font-semibold">{user.full_name}</div>
              <div className="truncate font-mono text-[11px] text-[#1b274a]/65">
                {user.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#1b274a]/75 hover:bg-rose-600/10 hover:text-rose-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            {!sidebarCollapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 flex-wrap items-center justify-between gap-3 border-b border-[#1b274a]/15 bg-[#f5ebd8]/90 px-6 backdrop-blur">
          <div className="flex items-center gap-3">
            <label
              htmlFor="active-project-select"
              className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#1b274a]/70"
            >
              Project
            </label>
            <select
              id="active-project-select"
              value={selectedProjectId ?? ""}
              onChange={(e) => setSelectedProjectId(e.target.value || null)}
              className="rounded-lg border border-[#1b274a]/20 bg-[#fbf6ec] px-2.5 py-1 text-xs font-medium text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            >
              {!projects?.length && <option value="">No projects yet</option>}
              {projects?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#1b274a]/20 bg-[#fbf6ec] p-0.5 text-[11px]">
              {(["USD", "INR"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`rounded-md px-2 py-0.5 font-mono font-semibold transition ${
                    currency === code
                      ? "bg-[#f38c2b] text-[#1b274a]"
                      : "text-[#1b274a]/70 hover:text-[#1b274a]"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1b274a]/20 bg-[#fbf6ec] px-2.5 py-1 text-xs font-semibold text-[#1b274a] transition hover:border-[#f38c2b]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#f38c2b]" />
              Docs
            </Link>
            <StatusBadge variant={health?.status === "ok" ? "ok" : "degraded"}>
              {health?.status === "ok" ? "API Online" : "API Offline"}
            </StatusBadge>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
