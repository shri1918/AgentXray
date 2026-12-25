"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { RunFilm } from "@/components/run/RunFilm";
import { SAMPLE_RUN } from "@/components/run/sampleRun";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function AuthLayout({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <div className="film grid min-h-screen lg:grid-cols-12">
      <div className="flex flex-col lg:col-span-5 lg:border-r lg:border-line">
        <header className="flex h-16 items-center justify-between border-b border-line px-5 sm:px-8">
          <BrandLogo href="/" />
          <Link href="/docs" className="rounded text-sm text-fg-2 transition-colors hover:text-fg">
            Docs
          </Link>
        </header>
        <main className="flex flex-1 items-center px-5 py-12 sm:px-8">
          <div className="mx-auto w-full max-w-[400px]">
            <h1 className="text-[32px] font-medium leading-9">{title}</h1>
            <p className="mt-3 text-[15px] leading-[22px] text-fg-2">{intro}</p>
            {children}
          </div>
        </main>
      </div>

      <aside
        aria-label="Sample run"
        className="hidden flex-col justify-end bg-sunken lg:col-span-7 lg:flex"
      >
        <p className="max-w-[440px] px-5 pb-8 text-xl leading-7 text-fg-2">
          One customer question, six steps. The slow one is the order lookup
        </p>
        <RunFilm spans={SAMPLE_RUN} selectedId="d" rowHeight={64} className="border-t border-line" />
      </aside>
    </div>
  );
}

export function AuthField({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex justify-between text-sm">
        <label htmlFor={id}>{label}</label>
        {hint && <span className="text-fg-3">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-lg bg-bad-wash px-4 py-3 text-sm text-bad">
      {children}
    </div>
  );
}
