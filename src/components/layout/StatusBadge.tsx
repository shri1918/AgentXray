import type { ReactNode } from "react";

type BadgeVariant = "ok" | "degraded" | "loading" | "neutral";

const DOT_CLASSES: Record<BadgeVariant, string> = {
  ok: "bg-good",
  degraded: "bg-bad",
  loading: "bg-examined live",
  neutral: "bg-fg-3",
};

export function traceVariant(status: string): BadgeVariant {
  if (status === "ok") return "ok";
  if (status === "error") return "degraded";
  if (status === "running") return "loading";
  return "neutral";
}

export function StatusBadge({
  variant,
  children,
}: {
  variant: BadgeVariant;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap text-[13px] ${
        variant === "degraded" ? "text-bad" : "text-fg-2"
      }`}
    >
      <span className={`size-1.5 shrink-0 rounded-full ${DOT_CLASSES[variant]}`} />
      {children}
    </span>
  );
}
