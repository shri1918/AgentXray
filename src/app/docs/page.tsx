"use client";

import Link from "next/link";
import { DocsGuideContent } from "@/components/docs/DocsGuideContent";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { BrandLogo } from "@/components/ui/BrandLogo";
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
      <header className="sticky top-0 z-20 border-b border-[#1b274a]/12 bg-[#e7d7ba]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <BrandLogo href="/" showTagline />

          <div className="flex items-center gap-2.5">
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
              className="rounded-xl border border-[#1b274a]/20 bg-[#fbf6ec] px-3.5 py-1.5 text-xs font-semibold text-[#1b274a] transition hover:border-[#f38c2b]"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-[#f38c2b] px-3.5 py-1.5 text-xs font-bold text-[#1b274a] shadow-sm transition hover:bg-[#df7a1a]"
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
