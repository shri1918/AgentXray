"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AnalyticsCharts } from "@/components/analytics/AnalyticsCharts";
import { formatCost, KpiGrid } from "@/components/dashboard/KpiGrid";
import { AppShell, PageHeader } from "@/components/layout/AppShell";
import { StatusBadge, traceVariant } from "@/components/layout/StatusBadge";
import { formatMs } from "@/components/run/runSpans";
import { Segmented } from "@/components/ui/Segmented";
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
      <PageHeader title="Dashboard" detail="Computed from recorded traces and spans">
        <Segmented
          label="Period"
          value={days}
          onChange={setDays}
          options={[
            [1, "24 hours"],
            [7, "7 days"],
            [30, "30 days"],
          ]}
        />
      </PageHeader>

      {isLoading && <div className="panel h-[552px] p-5 text-sm text-fg-2">Loading</div>}

      {isError && (
        <div role="alert" className="rounded-lg bg-bad-wash px-4 py-3 text-sm text-bad">
          Could not load analytics: {error instanceof Error ? error.message : "unknown error"}
        </div>
      )}

      {summary && (
        <div className="space-y-6">
          <KpiGrid summary={summary} />
          <AnalyticsCharts summary={summary} />

          <section className="panel">
            <div className="flex h-14 items-center justify-between gap-4 px-5">
              <h2 className="text-base font-medium">Recent traces</h2>
              <Link href="/traces" className="link text-sm">
                Open all traces
              </Link>
            </div>

            {summary.recent_traces.length === 0 ? (
              <p className="border-t border-line px-5 py-12 text-sm text-fg-2">
                No traces in this period. Create an API key in{" "}
                <Link href="/projects" className="link">
                  Projects
                </Link>
                , then send a request through the proxy or the Python SDK.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Trace</th>
                      <th>Status</th>
                      <th>Provider</th>
                      <th>Model</th>
                      <th className="num">Latency</th>
                      <th className="num">Tokens in</th>
                      <th className="num">Tokens out</th>
                      <th className="num">Cost, USD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.recent_traces.map((t) => (
                      <tr key={t.id}>
                        <td>
                          <Link
                            href={`/traces?traceId=${encodeURIComponent(t.id)}`}
                            className="rounded text-fg underline-offset-4 hover:underline"
                          >
                            {t.name}
                          </Link>
                        </td>
                        <td>
                          <StatusBadge variant={traceVariant(t.status)}>{t.status}</StatusBadge>
                        </td>
                        <td>{t.provider ?? "None"}</td>
                        <td>{t.model ?? "None"}</td>
                        <td className="num">
                          {t.duration_ms !== null ? formatMs(t.duration_ms) : "Not finished"}
                        </td>
                        <td className="num">{t.input_tokens?.toLocaleString("en-US") ?? "None"}</td>
                        <td className="num">{t.output_tokens?.toLocaleString("en-US") ?? "None"}</td>
                        <td className="num">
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
          </section>
        </div>
      )}
    </AppShell>
  );
}
