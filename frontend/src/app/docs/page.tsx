"use client";

import { DocsGuideContent } from "@/components/docs/DocsGuideContent";
import { AppShell } from "@/components/layout/AppShell";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { useAuthStore } from "@/stores/authStore";

export default function DocsPage() {
  const accessToken = useAuthStore((s) => s.accessToken);

  if (accessToken) {
    return (
      <AppShell>
        <DocsGuideContent />
      </AppShell>
    );
  }

  return (
    <div className="film min-h-screen">
      <SiteHeader />
      <main className="sheet py-12 lg:py-20">
        <DocsGuideContent />
      </main>
      <SiteFooter />
    </div>
  );
}
