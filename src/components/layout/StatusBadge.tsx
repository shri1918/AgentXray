import type { ReactNode } from "react";

type BadgeVariant = "ok" | "degraded" | "loading" | "neutral";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  ok: "border-emerald-700/30 bg-emerald-600/12 text-[#1b274a]",
  degraded: "border-rose-700/35 bg-rose-600/12 text-rose-900",
  loading: "border-[#f38c2b]/60 bg-[#f38c2b]/20 text-[#1b274a]",
  neutral: "border-[#1b274a]/20 bg-[#dfd0b1] text-[#1b274a]",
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
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${VARIANT_CLASSES[variant]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[variant]}`} />
      {children}
    </span>
  );
}
