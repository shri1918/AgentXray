"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AnalyticsCharts } from "@/components/analytics/AnalyticsCharts";
import { formatCost, KpiGrid } from "@/components/dashboard/KpiGrid";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import { USD_TO_INR_RATE } from "@/utils/currency";

export default function DashboardPage() {
  const selectedProjectId = useAuthStore((s) => s.selectedProjectId);
  const [days, setDays] = useState(7);

  const { data: summary, isLoading, isError, error } = useQuery({
    queryKey: ["analytics", "overview", selectedProjectId, days],
    queryFn: () => apiClient.getGlobalAnalytics(selectedProjectId ?? undefined, days),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-100">
              Observability Overview
            </h1>
            <p className="text-xs text-slate-400">
              Real-time metrics computed from persisted traces and spans
            </p>
          </div>
          <div className="flex items-center gap-2">
            {[1, 7, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-md border px-2.5 py-1 font-mono text-xs transition ${
                  days === d
                    ? "border-teal-500/50 bg-teal-500/15 text-teal-200"
                    : "border-slate-800 bg-[#0A1730] text-slate-400 hover:text-slate-200"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        {isLoading && (
          <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-6 text-xs text-slate-400">
            Loading telemetry summary...
          </div>
        )}

        {isError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
            Failed to load analytics:{" "}
            {error instanceof Error ? error.message : "Unknown error"}
          </div>
        )}

        {summary && (
          <>
            <KpiGrid summary={summary} />
            <AnalyticsCharts summary={summary} />

            <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Recent Traces
                </h2>
                <Link
                  href="/traces"
                  className="text-xs text-teal-300 hover:text-teal-200"
                >
                  Open Live Inspector →
                </Link>
              </div>

              {summary.recent_traces.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No traces recorded yet. Create a project API key in{" "}
                  <Link href="/projects" className="text-teal-300 underline">
                    Projects
                  </Link>{" "}
                  and send a request through the proxy or Python SDK.
                </div>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Trace</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 pr-3 font-medium">Provider / Model</th>
                        <th className="py-2 pr-3 font-medium">Latency</th>
                        <th className="py-2 pr-3 font-medium">Tokens</th>
                        <th className="py-2 font-medium">Cost (USD)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {summary.recent_traces.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-800/30">
                          <td className="py-2 pr-3 font-mono text-slate-200">
                            <Link
                              href={`/traces?traceId=${encodeURIComponent(t.id)}`}
                              className="hover:text-teal-300"
                            >
                              {t.name}
                            </Link>
                          </td>
                          <td className="py-2 pr-3">
                            <StatusBadge
                              variant={
                                t.status === "ok"
                                  ? "ok"
                                  : t.status === "error"
                                    ? "degraded"
                                    : "loading"
                              }
                            >
                              {t.status}
                            </StatusBadge>
                          </td>
                          <td className="py-2 pr-3 font-mono text-slate-300">
                            {[t.provider, t.model].filter(Boolean).join(" / ") || "—"}
                          </td>
                          <td className="py-2 pr-3 font-mono text-slate-300">
                            {t.duration_ms !== null ? `${t.duration_ms.toFixed(1)} ms` : "—"}
                          </td>
                          <td className="py-2 pr-3 font-mono text-slate-300">
                            {t.input_tokens !== null || t.output_tokens !== null
                              ? `${t.input_tokens ?? 0} / ${t.output_tokens ?? 0}`
                              : "—"}
                          </td>
                          <td className="py-2 font-mono text-slate-300">
                            {t.estimated_cost_usd !== null
                              ? formatCost(
                                  t.estimated_cost_usd,
                                  t.estimated_cost_usd * USD_TO_INR_RATE,
                                  "USD",
                                )
                              : "Unavailable"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
