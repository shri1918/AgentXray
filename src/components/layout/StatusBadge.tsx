import type { ReactNode } from "react";

type BadgeVariant = "ok" | "degraded" | "loading" | "neutral";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  ok: "border-teal-500/40 bg-teal-500/10 text-teal-300",
  degraded: "border-rose-500/40 bg-rose-500/10 text-rose-300",
  loading: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  neutral: "border-slate-700 bg-slate-800/70 text-slate-300",
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  ok: "bg-teal-400",
  degraded: "bg-rose-400",
  loading: "bg-amber-400 animate-pulse",
  neutral: "bg-slate-400",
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
      className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[variant]}`} />
      {children}
    </span>
  );
}
