"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { AnalyticsCharts } from "@/components/analytics/AnalyticsCharts";
import { formatCost, KpiGrid } from "@/components/dashboard/KpiGrid";
import { AppShell } from "@/components/layout/AppShell";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { USD_TO_INR_RATE } from "@/utils/currency";

export default function AnalyticsPage() {
  const queryClient = useQueryClient();
  const selectedProjectId = useAuthStore((s) => s.selectedProjectId);
  const currency = useUIStore((s) => s.currency);

  const [provider, setProvider] = useState("openai");
  const [model, setModel] = useState("");
  const [inRate, setInRate] = useState("0.15");
  const [outRate, setOutRate] = useState("0.60");

  const { data: summary } = useQuery({
    queryKey: ["analytics", "detail", selectedProjectId],
    queryFn: () => apiClient.getGlobalAnalytics(selectedProjectId ?? undefined, 30),
  });

  const { data: pricing } = useQuery({
    queryKey: ["pricing"],
    queryFn: apiClient.listPricing,
  });

  const upsertPricingMut = useMutation({
    mutationFn: apiClient.upsertPricing,
    onSuccess: () => {
      setModel("");
      queryClient.invalidateQueries({ queryKey: ["pricing"] });
    },
  });

  const handleSavePricing = (e: FormEvent) => {
    e.preventDefault();
    if (!model.trim()) return;
    upsertPricingMut.mutate({
      provider,
      model: model.trim(),
      input_cost_per_1m_usd: Number(inRate),
      output_cost_per_1m_usd: Number(outRate),
    });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-lg font-semibold text-slate-100">
            Token, Cost &amp; Latency Analytics
          </h1>
          <p className="text-xs text-slate-400">
            30-day usage breakdown, slowest/most expensive traces, and custom pricing registry
          </p>
        </div>

        {summary && (
          <>
            <KpiGrid summary={summary} />
            <AnalyticsCharts summary={summary} />

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Most Expensive Traces
                </h2>
                <div className="mt-3 space-y-2 text-xs">
                  {summary.most_expensive_traces.length === 0 ? (
                    <div className="text-slate-500">No cost-attributed traces yet.</div>
                  ) : (
                    summary.most_expensive_traces.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded border border-slate-800 bg-[#071124] px-3 py-2 font-mono"
                      >
                        <span className="truncate text-slate-200">{t.name}</span>
                        <span className="text-teal-300">
                          {formatCost(
                            t.estimated_cost_usd,
                            t.estimated_cost_usd !== null
                              ? t.estimated_cost_usd * USD_TO_INR_RATE
                              : null,
                            currency,
                          )}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Slowest Traces
                </h2>
                <div className="mt-3 space-y-2 text-xs">
                  {summary.slowest_traces.length === 0 ? (
                    <div className="text-slate-500">No latency measurements yet.</div>
                  ) : (
                    summary.slowest_traces.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded border border-slate-800 bg-[#071124] px-3 py-2 font-mono"
                      >
                        <span className="truncate text-slate-200">{t.name}</span>
                        <span className="text-sky-300">
                          {t.duration_ms !== null ? `${t.duration_ms.toFixed(1)} ms` : "—"}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Model Pricing Registry (USD per 1M tokens)
          </h2>
          <form onSubmit={handleSavePricing} className="mt-3 grid gap-2 sm:grid-cols-5">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="rounded border border-slate-700 bg-[#060F20] px-2.5 py-1.5 text-xs text-slate-100"
            >
              <option value="openai">openai</option>
              <option value="anthropic">anthropic</option>
              <option value="gemini">gemini</option>
              <option value="ollama">ollama</option>
              <option value="vllm">vllm</option>
            </select>
            <input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Model ID"
              required
              className="rounded border border-slate-700 bg-[#060F20] px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="number"
              step="0.001"
              value={inRate}
              onChange={(e) => setInRate(e.target.value)}
              placeholder="Input $/1M"
              className="rounded border border-slate-700 bg-[#060F20] px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="number"
              step="0.001"
              value={outRate}
              onChange={(e) => setOutRate(e.target.value)}
              placeholder="Output $/1M"
              className="rounded border border-slate-700 bg-[#060F20] px-2.5 py-1.5 text-xs text-slate-100"
            />
            <button
              type="submit"
              className="rounded bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
            >
              Save Rate
            </button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Provider</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Input / 1M</th>
                  <th className="py-2">Output / 1M</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {pricing?.map((row) => (
                  <tr key={row.id}>
                    <td className="py-1.5 pr-3 text-teal-300">{row.provider}</td>
                    <td className="py-1.5 pr-3 text-slate-200">{row.model}</td>
                    <td className="py-1.5 pr-3 text-slate-300">
                      ${row.input_cost_per_1m_usd.toFixed(4)}
                    </td>
                    <td className="py-1.5 text-slate-300">
                      ${row.output_cost_per_1m_usd.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
