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
            <h1 className="text-lg font-extrabold text-[#1b274a]">
              Observability Overview
            </h1>
            <p className="text-xs text-[#1b274a]/70">
              Real-time metrics computed from persisted traces and spans
            </p>
          </div>
          <div className="flex items-center gap-2">
            {[1, 7, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                  days === d
                    ? "border-[#f38c2b] bg-[#f38c2b] text-[#1b274a] shadow-sm"
                    : "border-[#1b274a]/20 bg-[#fbf6ec] text-[#1b274a]/75 hover:border-[#f38c2b]"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        {isLoading && (
          <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-6 text-xs text-[#1b274a]/70">
            Loading telemetry summary...
          </div>
        )}

        {isError && (
          <div className="rounded-xl border border-rose-600/30 bg-rose-50 p-4 text-xs text-rose-900">
            Failed to load analytics:{" "}
            {error instanceof Error ? error.message : "Unknown error"}
          </div>
        )}

        {summary && (
          <>
            <KpiGrid summary={summary} />
            <AnalyticsCharts summary={summary} />

            <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#1b274a]">
                  Recent Traces
                </h2>
                <Link
                  href="/traces"
                  className="text-xs font-bold text-[#f38c2b] hover:underline"
                >
                  Open Live Inspector →
                </Link>
              </div>

              {summary.recent_traces.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#1b274a]/65">
                  No traces recorded yet. Create a project API key in{" "}
                  <Link href="/projects" className="font-bold text-[#f38c2b] underline">
                    Projects
                  </Link>{" "}
                  and send a request through the proxy or Python SDK.
                </div>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#1b274a]/15 text-[#1b274a]/70">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">Trace</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 pr-3 font-semibold">Provider / Model</th>
                        <th className="py-2 pr-3 font-semibold">Latency</th>
                        <th className="py-2 pr-3 font-semibold">Tokens</th>
                        <th className="py-2 font-semibold">Cost (USD)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1b274a]/10">
                      {summary.recent_traces.map((t) => (
                        <tr key={t.id} className="hover:bg-[#f5ebd8]/70">
                          <td className="py-2 pr-3 font-mono font-semibold text-[#1b274a]">
                            <Link
                              href={`/traces?traceId=${encodeURIComponent(t.id)}`}
                              className="hover:text-[#f38c2b]"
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
                          <td className="py-2 pr-3 font-mono text-[#1b274a]/80">
                            {[t.provider, t.model].filter(Boolean).join(" / ") || "—"}
                          </td>
                          <td className="py-2 pr-3 font-mono text-[#1b274a]/80">
                            {t.duration_ms !== null ? `${t.duration_ms.toFixed(1)} ms` : "—"}
                          </td>
                          <td className="py-2 pr-3 font-mono text-[#1b274a]/80">
                            {t.input_tokens !== null || t.output_tokens !== null
                              ? `${t.input_tokens ?? 0} / ${t.output_tokens ?? 0}`
                              : "—"}
                          </td>
                          <td className="py-2 font-mono text-[#1b274a]/80">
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
