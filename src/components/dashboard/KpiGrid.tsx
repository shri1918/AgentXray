"use client";

import { useUIStore } from "@/stores/uiStore";
import type { AnalyticsSummary } from "@/types/api";

export function formatCost(usd: number | null, inr: number | null, currency: "USD" | "INR"): string {
  if (usd === null || inr === null) return "Unavailable";
  if (currency === "INR") return `₹${inr.toFixed(4)}`;
  return `$${usd.toFixed(4)}`;
}

export function KpiGrid({ summary }: { summary: AnalyticsSummary }) {
  const currency = useUIStore((s) => s.currency);
  const n = (value: number) => value.toLocaleString("en-US");
  const ms = (value: number | null) =>
    value === null ? "No data" : `${Math.round(value).toLocaleString("en-US")} ms`;

  const stats = [
    {
      label: "Requests",
      value: n(summary.total_requests),
      sub: `${n(summary.successful_requests)} ok, ${n(summary.failed_requests)} failed`,
    },
    {
      label: "Error rate",
      value: `${summary.error_rate.toFixed(2)}%`,
      sub: "Failed out of all requests",
    },
    {
      label: "P95 latency",
      value: ms(summary.p95_latency_ms),
      sub: `Average ${ms(summary.avg_latency_ms).toLowerCase()}`,
    },
    {
      label: "Tokens",
      value: n(summary.total_tokens),
      sub: `${n(summary.total_input_tokens)} in, ${n(summary.total_output_tokens)} out`,
    },
    {
      label: `Estimated cost, ${currency}`,
      value: formatCost(summary.estimated_cost_usd, summary.estimated_cost_inr, currency),
      sub:
        summary.cost_unavailable_count > 0
          ? `${n(summary.cost_unavailable_count)} traces have no usage or price`
          : "From recorded usage",
    },
    {
      label: "Active projects",
      value: n(summary.active_projects),
      sub: `Using ${summary.provider_distribution.length} providers`,
    },
  ];

  return (
    <dl className="panel grid grid-cols-2 gap-px bg-line! lg:grid-cols-3 2xl:grid-cols-6">
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0 bg-card px-5 py-4">
          <dt className="truncate text-sm text-fg-2">{stat.label}</dt>
          <dd className="mt-2 truncate text-2xl font-medium leading-8 tabular-nums sm:text-[28px]">
            {stat.value}
          </dd>
          <dd className="mt-1 text-[13px] leading-5 tabular-nums text-fg-3">{stat.sub}</dd>
        </div>
      ))}
    </dl>
  );
}
