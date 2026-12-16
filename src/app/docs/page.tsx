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
    <div className="min-h-screen bg-[#e7d7ba] text-[#1b274a]">
      <header className="sticky top-0 z-20 border-b border-[#1b274a]/15 bg-[#e7d7ba]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1b274a] font-mono text-xs font-bold text-[#f38c2b] shadow-sm">
              AX
            </span>
            <span className="text-base font-bold tracking-tight text-[#1b274a]">
              AgentXray
            </span>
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
              className="rounded-lg border border-[#1b274a]/25 bg-[#fbf6ec] px-3 py-1.5 text-xs font-semibold text-[#1b274a] hover:border-[#f38c2b]"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-[#f38c2b] px-3 py-1.5 text-xs font-bold text-[#1b274a] shadow-sm hover:bg-[#df7a1a]"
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
