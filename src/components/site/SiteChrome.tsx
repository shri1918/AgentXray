"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useHealth } from "@/hooks/useHealth";

const LINKS = [
  { href: "/#models", label: "Models" },
  { href: "/#product", label: "Product" },
  { href: "/#workflow", label: "How it works" },
  { href: "/docs", label: "Docs" },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-page">
      <div className="sheet flex h-16 items-center gap-8">
        <BrandLogo href="/" />
        <nav aria-label="Main" className="hidden items-center gap-6 text-sm text-fg-2 md:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="rounded transition-colors hover:text-fg">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-5">
          <Link
            href="/login"
            className="hidden rounded text-sm text-fg-2 transition-colors hover:text-fg sm:inline"
          >
            Sign in
          </Link>
          <Link href="/register" className="btn btn-primary">
            Create account
          </Link>
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="-mr-2 flex size-9 items-center justify-center rounded-lg text-fg-2 md:hidden"
          >
            {open ? <X className="size-[18px]" strokeWidth={1.5} /> : <Menu className="size-[18px]" strokeWidth={1.5} />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Main" className="sheet border-t border-line py-2 md:hidden">
          {[...LINKS, { href: "/login", label: "Sign in" }].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="flex h-11 items-center text-[15px] text-fg-2"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

export function ApiStatus() {
  const { data: health, isLoading } = useHealth();
  const online = health?.status === "ok";
  return (
    <StatusBadge variant={isLoading ? "loading" : online ? "ok" : "degraded"}>
      {isLoading
        ? "Checking API"
        : online
          ? `API online, ${health.storage_backend}`
          : "API offline"}
    </StatusBadge>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="sheet flex flex-wrap items-center gap-x-8 gap-y-4 py-8 text-sm text-fg-2">
        <span>AgentXray, open source under the MIT License</span>
        <ApiStatus />
        <nav aria-label="Footer" className="flex flex-wrap gap-6 md:ml-auto">
          <Link href="/docs" className="transition-colors hover:text-fg">Documentation</Link>
          <Link href="/login" className="transition-colors hover:text-fg">Sign in</Link>
          <Link href="/register" className="transition-colors hover:text-fg">Create account</Link>
        </nav>
      </div>
    </footer>
  );
}
