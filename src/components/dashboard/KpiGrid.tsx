"use client";

import { Activity, AlertTriangle, Clock, Coins, Layers, Zap } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";
import type { AnalyticsSummary } from "@/types/api";

export function formatCost(usd: number | null, inr: number | null, currency: "USD" | "INR"): string {
  if (usd === null || inr === null) return "Unavailable";
  if (currency === "INR") return `₹${inr.toFixed(4)}`;
  return `$${usd.toFixed(4)}`;
}

export function KpiGrid({ summary }: { summary: AnalyticsSummary }) {
  const currency = useUIStore((s) => s.currency);
  const cards = [
    {
      label: "Total Requests",
      value: summary.total_requests.toLocaleString(),
      sub: `${summary.successful_requests} ok · ${summary.failed_requests} failed`,
      icon: <Activity className="h-4 w-4 text-[#f38c2b]" />,
    },
    {
      label: "Error Rate",
      value: `${summary.error_rate.toFixed(2)}%`,
      sub: `${summary.failed_requests} errors`,
      icon: <AlertTriangle className="h-4 w-4 text-rose-600" />,
    },
    {
      label: "Avg / P95 Latency",
      value:
        summary.avg_latency_ms !== null
          ? `${summary.avg_latency_ms.toFixed(1)} ms`
          : "—",
      sub:
        summary.p95_latency_ms !== null
          ? `P95: ${summary.p95_latency_ms.toFixed(1)} ms`
          : "No latency data",
      icon: <Clock className="h-4 w-4 text-[#1b274a]" />,
    },
    {
      label: "Total Tokens",
      value: summary.total_tokens.toLocaleString(),
      sub: `${summary.total_input_tokens.toLocaleString()} in · ${summary.total_output_tokens.toLocaleString()} out`,
      icon: <Zap className="h-4 w-4 text-[#f38c2b]" />,
    },
    {
      label: `Estimated Cost (${currency})`,
      value: formatCost(summary.estimated_cost_usd, summary.estimated_cost_inr, currency),
      sub:
        summary.cost_unavailable_count > 0
          ? `${summary.cost_unavailable_count} traces missing usage/pricing`
          : "Based on recorded usage",
      icon: <Coins className="h-4 w-4 text-emerald-700" />,
    },
    {
      label: "Active Projects",
      value: summary.active_projects.toString(),
      sub: `${summary.provider_distribution.length} active providers`,
      icon: <Layers className="h-4 w-4 text-[#1b274a]" />,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-2xl border border-[#1b274a]/12 bg-[#fbf6ec]/95 p-5 shadow-[0_8px_24px_-12px_rgba(27,39,74,0.14)] transition hover:-translate-y-0.5 hover:border-[#f38c2b]/60"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#1b274a]/70">
            <span>{card.label}</span>
            <span className="rounded-xl bg-[#e7d7ba] p-2">{card.icon}</span>
          </div>
          <div className="mt-2.5 font-mono text-2xl font-extrabold tabular-nums tracking-tight text-[#1b274a]">
            {card.value}
          </div>
          <div className="mt-1 text-[11px] font-medium text-[#1b274a]/65">{card.sub}</div>
        </div>
      ))}
    </div>
  );
}
