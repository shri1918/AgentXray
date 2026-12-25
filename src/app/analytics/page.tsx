"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AnalyticsCharts } from "@/components/analytics/AnalyticsCharts";
import { formatCost, KpiGrid } from "@/components/dashboard/KpiGrid";
import { AppShell, PageHeader } from "@/components/layout/AppShell";
import { formatMs } from "@/components/run/runSpans";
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
      <PageHeader title="Analytics" detail="Tokens, cost and latency over the last 30 days" />

      <div className="space-y-6">
        {summary && (
          <>
            <KpiGrid summary={summary} />
            <AnalyticsCharts summary={summary} />

            <div className="panel grid gap-px bg-line! lg:grid-cols-12">
            <section className="bg-card min-w-0 lg:col-span-7">
              <h2 className="flex h-14 items-center px-5 text-base font-medium">Slowest traces</h2>
              {summary.slowest_traces.length === 0 ? (
                <p className="border-t border-line px-5 py-8 text-sm text-fg-2">No latency recorded yet</p>
              ) : (
                <ol>
                  {summary.slowest_traces.map((t) => (
                    <li key={t.id} className="border-t border-line">
                      <Link
                        href={`/traces?traceId=${encodeURIComponent(t.id)}`}
                        className="flex h-11 items-center justify-between gap-4 px-5 text-sm transition-colors hover:bg-sunken focus-visible:-outline-offset-2"
                      >
                        <span className="min-w-0 truncate">
                          {t.name}
                          {t.model && <span className="ml-3 text-fg-3">{t.model}</span>}
                        </span>
                        <span className="shrink-0 tabular-nums text-fg-2">
                          {t.duration_ms !== null ? formatMs(t.duration_ms) : "Not finished"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section className="bg-card min-w-0 lg:col-span-5">
              <h2 className="flex h-14 items-center px-5 text-base font-medium">Most expensive traces</h2>
              {summary.most_expensive_traces.length === 0 ? (
                <p className="border-t border-line px-5 py-8 text-sm text-fg-2">No traces with a cost yet</p>
              ) : (
                <ol>
                  {summary.most_expensive_traces.map((t) => (
                    <li key={t.id} className="border-t border-line">
                      <Link
                        href={`/traces?traceId=${encodeURIComponent(t.id)}`}
                        className="flex h-11 items-center justify-between gap-4 px-5 text-sm transition-colors hover:bg-sunken focus-visible:-outline-offset-2"
                      >
                        <span className="min-w-0 truncate">
                          {t.name}
                          {t.model && <span className="ml-3 text-fg-3">{t.model}</span>}
                        </span>
                        <span className="shrink-0 tabular-nums text-fg-2">
                          {formatCost(
                            t.estimated_cost_usd,
                            t.estimated_cost_usd !== null
                              ? t.estimated_cost_usd * USD_TO_INR_RATE
                              : null,
                            currency,
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            </div>
          </>
        )}

        <section className="panel">
          <div className="px-5 pb-5 pt-4">
            <h2 className="text-base font-medium">Model prices</h2>
            <p className="mt-1 text-sm text-fg-2">USD per million tokens, used to estimate cost</p>
            <form
              onSubmit={handleSavePricing}
              className="mt-5 grid items-end gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[160px_minmax(0,1fr)_160px_160px_auto]"
            >
              <label>
                <span className="mb-1.5 block text-fg-2">Provider</span>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="field"
                >
                  <option value="openai">openai</option>
                  <option value="anthropic">anthropic</option>
                  <option value="gemini">gemini</option>
                  <option value="ollama">ollama</option>
                  <option value="vllm">vllm</option>
                </select>
              </label>
              <label>
                <span className="mb-1.5 block text-fg-2">Model ID</span>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="gpt-4o-mini"
                  required
                  className="field"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-fg-2">Input price</span>
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={inRate}
                  onChange={(e) => setInRate(e.target.value)}
                  className="field tabular-nums"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-fg-2">Output price</span>
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={outRate}
                  onChange={(e) => setOutRate(e.target.value)}
                  className="field tabular-nums"
                />
              </label>
              <button type="submit" disabled={upsertPricingMut.isPending} className="btn btn-primary">
                Save price
              </button>
            </form>
            {upsertPricingMut.isError && (
              <p role="alert" className="mt-3 text-sm text-bad">
                Could not save the price
              </p>
            )}
          </div>

          <div className="overflow-x-auto border-t border-line">
            <table className="table">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Model</th>
                  <th className="num">Input</th>
                  <th className="num">Output</th>
                </tr>
              </thead>
              <tbody>
                {pricing?.map((row) => (
                  <tr key={row.id}>
                    <td>{row.provider}</td>
                    <td className="text-fg!">{row.model}</td>
                    <td className="num">${row.input_cost_per_1m_usd.toFixed(4)}</td>
                    <td className="num">${row.output_cost_per_1m_usd.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
