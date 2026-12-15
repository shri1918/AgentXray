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
      <div className="flex min-h-screen items-center justify-center bg-[#060F20] text-xs text-slate-400">
        Redirecting to login...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#060F20] text-slate-100">
      <aside
        className={`flex flex-col border-r border-slate-800/80 bg-[#081327] transition-all duration-150 ${
          sidebarCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-4">
          {!sidebarCollapsed && (
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md border border-teal-500/40 bg-teal-500/15 font-mono text-xs font-bold text-teal-300">
                AX
              </span>
              <span className="text-sm font-semibold tracking-tight text-slate-100">
                AgentXray
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"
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
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition ${
                  active
                    ? "border border-teal-500/35 bg-teal-500/12 text-teal-200"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`}
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-3">
          {!sidebarCollapsed && user && (
            <div className="mb-2 truncate text-xs text-slate-300">
              <div className="font-medium">{user.full_name}</div>
              <div className="truncate font-mono text-[11px] text-slate-500">
                {user.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-400 hover:bg-slate-800/70 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            {!sidebarCollapsed && <span>Sign out</span>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#071124]/95 px-6">
          <div className="flex items-center gap-3">
            <label
              htmlFor="active-project-select"
              className="font-mono text-[11px] uppercase tracking-wider text-slate-400"
            >
              Project
            </label>
            <select
              id="active-project-select"
              value={selectedProjectId ?? ""}
              onChange={(e) => setSelectedProjectId(e.target.value || null)}
              className="rounded-md border border-slate-700 bg-[#0B1934] px-2.5 py-1 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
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
            <div className="inline-flex rounded-md border border-slate-700 bg-[#0B1934] p-0.5 text-[11px]">
              {(["USD", "INR"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`rounded px-2 py-0.5 font-mono transition ${
                    currency === code
                      ? "bg-teal-500/20 text-teal-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <Link
              href="/docs"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0B1934] px-2.5 py-1 text-xs text-slate-300 transition hover:border-teal-500/50 hover:text-teal-200"
            >
              <BookOpen className="h-3.5 w-3.5 text-teal-400" />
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
