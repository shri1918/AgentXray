"use client";

import Link from "next/link";
import { DocsGuideContent } from "@/components/docs/DocsGuideContent";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { useHealth } from "@/hooks/useHealth";
import { useAuthStore } from "@/stores/authStore";

export default function DocsPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const { data: health, isLoading } = useHealth();

  if (accessToken) {
    return (
      <AppShell>
        <DocsGuideContent />
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-[#060F20] text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#060F20]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md border border-teal-500/40 bg-teal-500/15 font-mono text-xs font-bold text-teal-300">
              AX
            </span>
            <span className="text-base font-semibold tracking-tight">AgentXray</span>
          </Link>

          <div className="flex items-center gap-3">
            <StatusBadge
              variant={
                isLoading ? "loading" : health?.status === "ok" ? "ok" : "degraded"
              }
            >
              {isLoading
                ? "Checking API..."
                : health?.status === "ok"
                  ? `Backend Online (${health.storage_backend})`
                  : "Backend Offline"}
            </StatusBadge>
            <Link
              href="/login"
              className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-teal-500/50"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-md bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="px-6 py-10">
        <DocsGuideContent />
      </main>
    </div>
  );
}
