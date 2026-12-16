import type { ReactNode } from "react";

type BadgeVariant = "ok" | "degraded" | "loading" | "neutral";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  ok: "border-emerald-700/25 bg-emerald-600/10 text-[#1b274a]",
  degraded: "border-rose-700/30 bg-rose-600/10 text-rose-900",
  loading: "border-[#f38c2b]/50 bg-[#f38c2b]/18 text-[#1b274a]",
  neutral: "border-[#1b274a]/15 bg-[#f5ebd8] text-[#1b274a]",
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  ok: "bg-emerald-600",
  degraded: "bg-rose-600",
  loading: "bg-[#f38c2b] animate-pulse",
  neutral: "bg-[#1b274a]/60",
};

export function StatusBadge({
  variant,
  children,
}: {
  variant: BadgeVariant;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-tight ${VARIANT_CLASSES[variant]}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASSES[variant]}`} />
      {children}
    </span>
  );
}
